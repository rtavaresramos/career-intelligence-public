import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { access, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const BINARY_PATH = path.join(tmpdir(), 'career-intelligence-vision-ocr-v2');
let compilePromise = null;

const SWIFT_VISION_OCR_SCRIPT = `
import Foundation
import Vision
import ImageIO

guard CommandLine.arguments.count > 1 else {
  fputs("Missing image path\\n", stderr)
  exit(1)
}

let imageUrl = URL(fileURLWithPath: CommandLine.arguments[1])
let thumbOptions: [CFString: Any] = [
  kCGImageSourceCreateThumbnailFromImageAlways: true,
  kCGImageSourceCreateThumbnailWithTransform: true,
  kCGImageSourceThumbnailMaxPixelSize: 1800
]
guard let source = CGImageSourceCreateWithURL(imageUrl as CFURL, nil),
      let cgImage = CGImageSourceCreateThumbnailAtIndex(source, 0, thumbOptions as CFDictionary) else {
  fputs("Could not decode image\\n", stderr)
  exit(1)
}

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = true
request.recognitionLanguages = ["en-US", "de-DE", "pt-BR"]

let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
do {
  try handler.perform([request])
  let observations = request.results ?? []
  let sorted = observations.sorted { a, b in
    let ay = 1.0 - a.boundingBox.midY
    let by = 1.0 - b.boundingBox.midY
    if abs(ay - by) > 0.015 { return ay < by }
    return a.boundingBox.minX < b.boundingBox.minX
  }
  let lines = sorted.compactMap { $0.topCandidates(1).first?.string }
  print(lines.joined(separator: "\\n"))
} catch {
  fputs("Vision OCR failed: \\(error)\\n", stderr)
  exit(1)
}
`;

async function ensureCompiledBinary() {
  try {
    await access(BINARY_PATH);
    return BINARY_PATH;
  } catch {
    // Compile once on first use
  }
  if (!compilePromise) {
    compilePromise = (async () => {
      const srcPath = path.join(tmpdir(), `career-intelligence-ocr-${randomUUID()}.swift`);
      try {
        await writeFile(srcPath, SWIFT_VISION_OCR_SCRIPT, 'utf8');
        await execFileAsync('/usr/bin/swiftc', ['-O', srcPath, '-o', BINARY_PATH], {
          timeout: 60_000,
          maxBuffer: 2 * 1024 * 1024,
        });
        return BINARY_PATH;
      } finally {
        await unlink(srcPath).catch(() => {});
        compilePromise = null;
      }
    })();
  }
  return compilePromise;
}

export function parseImageDataUrl(dataUrl) {
  const match = String(dataUrl ?? '').match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (!buffer.length || buffer.length > 8 * 1024 * 1024) return null;
  return { ext, buffer };
}

export async function extractTextFromImageDataUrl(dataUrl) {
  const parsed = parseImageDataUrl(dataUrl);
  if (!parsed) {
    const error = new Error('Unsupported image format. Paste a PNG, JPEG, or WebP screenshot (up to 8 MB).');
    error.status = 400;
    error.code = 'INVALID_IMAGE';
    throw error;
  }

  const imgPath = path.join(tmpdir(), `ci-ocr-${randomUUID()}.${parsed.ext}`);

  try {
    await writeFile(imgPath, parsed.buffer);
    const bin = await ensureCompiledBinary();
    const { stdout } = await execFileAsync(bin, [imgPath], {
      timeout: 60_000,
      maxBuffer: 2 * 1024 * 1024,
    });
    return stdout.trim();
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'OCR failed';
    const err = new Error(`macOS Vision OCR could not read this screenshot: ${detail}`);
    err.status = 502;
    err.code = 'OCR_FAILED';
    throw err;
  } finally {
    await unlink(imgPath).catch(() => {});
  }
}
