import { useEffect, useRef, useState } from "react";
import Cropper, { type Area, type Point, type Size } from "react-easy-crop";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { Button } from "@/components/ui/button";
import { BANNER_HEIGHT, BANNER_WIDTH } from "@/lib/publisher-page";

const ASPECT = BANNER_WIDTH / BANNER_HEIGHT;
const MAX_ZOOM = 3;

// Số px ảnh gốc theo chiều ngang nằm trong khung khi zoom = 1 (khung vừa khít trong ảnh)
const coveredWidth = (image: Size) =>
  Math.min(image.width, image.height * ASPECT);

// Mức nhỏ nhất: cả ảnh vừa lọt trong khung (tính theo cỡ gốc, không phụ thuộc cỡ hiện)
const fitZoom = (image: Size) =>
  Math.min(
    1,
    coveredWidth(image) / image.width,
    coveredWidth(image) / ASPECT / image.height,
  );

// Giữ ảnh nằm trong khung (ảnh nhỏ hơn khung) hoặc khung nằm trong ảnh (ảnh lớn hơn khung)
function keepInside(
  position: Point,
  image: Size,
  cropSize: Size,
  zoom: number,
): Point {
  // Cỡ ảnh đang hiện khi zoom = 1
  const scale = cropSize.width / coveredWidth(image);
  const maxX = Math.abs((image.width * scale * zoom) / 2 - cropSize.width / 2);
  const maxY = Math.abs(
    (image.height * scale * zoom) / 2 - cropSize.height / 2,
  );

  return {
    x: Math.min(Math.max(position.x, -maxX), maxX),
    y: Math.min(Math.max(position.y, -maxY), maxY),
  };
}

/**
 * Vẽ phần đã chọn ra canvas, rộng tối đa 1920 px (ảnh nhỏ hơn thì giữ cỡ, BE tự phóng).
 * Khung có thể rộng hơn ảnh (đã thu nhỏ): phần khung không có ảnh tô trắng.
 */
async function cropToFile(src: string, area: Area): Promise<File> {
  const image = new Image();
  image.src = src;
  await image.decode();

  const width = Math.min(Math.round(area.width), BANNER_WIDTH);
  const height = Math.round(width / ASPECT);
  const scale = width / area.width;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");

  if (context) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(
      image,
      -area.x * scale,
      -area.y * scale,
      image.naturalWidth * scale,
      image.naturalHeight * scale,
    );
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.92),
  );

  if (!blob) {
    throw new Error("Không cắt được ảnh");
  }

  return new File([blob], "banner.jpg", { type: "image/jpeg" });
}

/**
 * Figma "NXB / Trang NXB / Cắt banner": khung cố định 1920 × 700, kéo ảnh để chọn phần
 * hiện, thanh phóng to; thu nhỏ dưới mức phủ kín để giữ trọn ảnh, phần thừa tô trắng.
 * Bấm "Cắt và tải lên" thì trả file đã cắt cho trang gọi upload.
 */
export function BannerCropDialog({
  src,
  onClose,
  onCropped,
}: {
  // URL ảnh gốc (object URL của file vừa chọn)
  src: string;
  onClose: () => void;
  onCropped: (file: File) => void;
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  // Cỡ gốc của ảnh
  const [image, setImage] = useState<Size>();
  const [cropSize, setCropSize] = useState<Size>();
  const [area, setArea] = useState<Area>();
  const [isCropping, setIsCropping] = useState(false);
  const [error, setError] = useState<string>();

  const boxRef = useRef<HTMLDivElement>(null);
  const minZoom = image ? fitZoom(image) : 1;

  // Hộp thoại mở có hiệu ứng phóng 95% → 100%: thư viện đo ảnh lúc đang 95% nên lệch cỡ,
  // mà nó chỉ đo lại khi khung đổi cỡ. Hiệu ứng xong thì dựng lại Cropper để đo lại.
  const [measureKey, setMeasureKey] = useState(0);

  useEffect(() => {
    // Nghe ở document: lúc effect chạy, nội dung hộp thoại có thể chưa gắn vào DOM
    const remeasure = (event: AnimationEvent) => {
      if (
        event.target instanceof Node &&
        boxRef.current &&
        event.target.contains(boxRef.current)
      ) {
        setMeasureKey((key) => key + 1);
      }
    };

    document.addEventListener("animationend", remeasure);

    return () => document.removeEventListener("animationend", remeasure);
  }, []);

  const moveTo = (position: Point, nextZoom: number) =>
    setCrop(
      image && cropSize
        ? keepInside(position, image, cropSize, nextZoom)
        : position,
    );

  const zoomTo = (nextZoom: number) => {
    setZoom(nextZoom);
    setCrop((position) =>
      image && cropSize
        ? keepInside(position, image, cropSize, nextZoom)
        : position,
    );
  };

  const confirm = async () => {
    if (!area) {
      return;
    }

    setIsCropping(true);

    try {
      onCropped(await cropToFile(src, area));
    } catch {
      setError("Không đọc được ảnh này, hãy chọn ảnh khác");
      setIsCropping(false);
    }
  };

  return (
    <AppDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Cắt banner"
      description="Kéo ảnh để chọn phần hiện trên banner. Khung cố định 1920 × 700."
      width={960}
    >
      <div
        ref={boxRef}
        className="relative h-[min(470px,50dvh)] w-full overflow-hidden rounded-xl bg-[#1f1f26]"
      >
        <Cropper
          key={measureKey}
          image={src}
          crop={crop}
          zoom={zoom}
          minZoom={minZoom}
          maxZoom={MAX_ZOOM}
          aspect={ASPECT}
          objectFit="horizontal-cover"
          // Tự giữ vị trí (keepInside) vì restrictPosition của thư viện cắt vùng chọn vào trong ảnh
          restrictPosition={false}
          onCropChange={(position) => moveTo(position, zoom)}
          onZoomChange={zoomTo}
          onCropSizeChange={setCropSize}
          onCropComplete={(_, pixels) => setArea(pixels)}
          onMediaLoaded={(size) => {
            setImage({ width: size.naturalWidth, height: size.naturalHeight });
            setError(undefined);
          }}
        />
      </div>
      <label className="flex items-center gap-4 text-base font-semibold">
        Phóng to
        <input
          type="range"
          min={minZoom}
          max={MAX_ZOOM}
          step="any"
          value={zoom}
          onChange={(event) => zoomTo(Number(event.target.value))}
          className="w-80 max-w-full accent-primary"
        />
      </label>
      <p
        role={error ? "alert" : undefined}
        className={
          error
            ? "text-[15px] font-semibold text-[#ff6d6d]"
            : "text-[15px] font-semibold text-foreground/55"
        }
      >
        {error ?? "Ảnh nên rộng ít nhất 1920 px để không bị mờ."}
      </p>
      <div className="flex justify-end gap-3">
        <Button
          type="button"
          className={actionButton("secondary")}
          onClick={onClose}
        >
          Hủy
        </Button>
        <Button
          type="button"
          className={actionButton("primary")}
          disabled={!area || isCropping}
          onClick={() => void confirm()}
        >
          Cắt và tải lên
        </Button>
      </div>
    </AppDialog>
  );
}
