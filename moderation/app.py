"""Lọc lời bình bằng ViHateT5 (tác vụ hate-speech-detection: CLEAN / OFFENSIVE / HATE).

Chỉ chạy trong mạng nội bộ docker-compose, không mở cổng ra ngoài.
Model nằm ở volume MODELS_DIR, mỗi bản một thư mục; lần đầu chạy tự tải bản gốc
từ HuggingFace vào thư mục tạm rồi đổi tên (không để lại thư mục tải dở).
"""

import os
import shutil
import threading
from contextlib import asynccontextmanager

import torch
from fastapi import FastAPI, HTTPException
from huggingface_hub import snapshot_download
from pydantic import BaseModel
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

MODELS_DIR = os.environ.get("MODELS_DIR", "/models")
BASE_REPO = "tarudesu/ViHateT5-base-HSD"
BASE_VERSION = "vihatet5-base-hsd"
PREFIX = "hate-speech-detection: "
# Câu train ViHSD rất ngắn (TB ~18 token, 99% ≤ ~80) nên lời bình dài được cắt thành
# từng đoạn 100 token (không tính tiền tố), chấm từng đoạn rồi lấy nhãn nặng nhất
CHUNK_TOKENS = 100
# Thứ tự nặng dần: có đoạn HATE thì cả lời bình là HATE
LABELS = ["CLEAN", "OFFENSIVE", "HATE"]

state: dict = {}
# Một câu một lúc: CPU chạy song song nhiều câu thì chậm hơn chứ không nhanh hơn
lock = threading.Lock()


def ensure_base_model() -> str:
    path = os.path.join(MODELS_DIR, BASE_VERSION)

    if os.path.isdir(path):
        return path

    tmp = path + ".downloading"
    shutil.rmtree(tmp, ignore_errors=True)
    snapshot_download(
        BASE_REPO,
        local_dir=tmp,
        allow_patterns=["*.json", "*.bin", "*.model"],
        ignore_patterns=["training_args.bin"],
    )
    os.rename(tmp, path)
    return path


@asynccontextmanager
async def lifespan(_: FastAPI):
    path = ensure_base_model()
    state["tokenizer"] = AutoTokenizer.from_pretrained(path)
    model = AutoModelForSeq2SeqLM.from_pretrained(path)
    model.eval()
    state["model"] = model
    state["version"] = BASE_VERSION
    yield


app = FastAPI(lifespan=lifespan)


class ClassifyRequest(BaseModel):
    text: str


@app.get("/health")
def health():
    return {"status": "ok", "version": state.get("version")}


@app.post("/classify")
def classify(body: ClassifyRequest):
    tokenizer = state["tokenizer"]
    model = state["model"]

    # Cắt lời bình (chưa có tiền tố) thành từng đoạn 100 token rồi đổi lại thành chữ
    ids = tokenizer(body.text, add_special_tokens=False)["input_ids"]
    chunks = [
        tokenizer.decode(ids[i : i + CHUNK_TOKENS])
        for i in range(0, len(ids), CHUNK_TOKENS)
    ]

    if not chunks:
        return {"label": "CLEAN"}

    # Chấm mọi đoạn trong một lần (batch); padding cho các đoạn bằng độ dài nhau
    inputs = tokenizer(
        [PREFIX + chunk for chunk in chunks],
        return_tensors="pt",
        padding=True,
    )

    with lock, torch.inference_mode():
        output = model.generate(**inputs, max_new_tokens=8)

    # Model sinh nhãn chữ thường ("clean"), khác ví dụ chữ hoa trong bài báo
    labels = [
        text.strip().upper()
        for text in tokenizer.batch_decode(output, skip_special_tokens=True)
    ]

    for label in labels:
        if label not in LABELS:
            raise HTTPException(status_code=502, detail=f"Nhãn lạ: {label}")

    return {"label": max(labels, key=LABELS.index)}
