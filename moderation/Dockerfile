FROM python:3.12-slim

# torch bản CPU (máy chủ không có GPU), nhỏ hơn bản CUDA nhiều
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY app.py /app/app.py
WORKDIR /app

# Model KHÔNG đóng vào image: nằm ở volume /models, lần đầu chạy tự tải từ HuggingFace
ENV MODELS_DIR=/models
EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
