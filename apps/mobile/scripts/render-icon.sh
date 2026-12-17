#!/usr/bin/env bash
set -euo pipefail

ASSETS_DIR="$(cd "$(dirname "$0")/../assets" && pwd)"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

qlmanage -t -s 1024 -o "$TMP_DIR" "$ASSETS_DIR/icon.svg" >/dev/null 2>&1

swift - "$TMP_DIR/icon.svg.png" "$ASSETS_DIR/icon.png" "$ASSETS_DIR/splash-icon.png" <<'SWIFT'
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

func loadImage(_ path: String) -> CGImage {
  let url = URL(fileURLWithPath: path)
  guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
        let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
    fputs("Failed to load image at \(path)\n", stderr)
    exit(1)
  }
  return image
}

func savePNG(_ image: CGImage, to path: String) {
  let url = URL(fileURLWithPath: path)
  guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
    fputs("Failed to create PNG destination at \(path)\n", stderr)
    exit(1)
  }
  CGImageDestinationAddImage(dest, image, nil)
  if !CGImageDestinationFinalize(dest) {
    fputs("Failed to write PNG at \(path)\n", stderr)
    exit(1)
  }
}

func drawBikeGlyph(in ctx: CGContext) {
  ctx.setStrokeColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 1.0)
  ctx.setLineWidth(2.3)
  ctx.setLineCap(.round)
  ctx.setLineJoin(.round)

  ctx.addEllipse(in: CGRect(x: 6.0 - 3.5, y: 16.0 - 3.5, width: 7.0, height: 7.0))
  ctx.addEllipse(in: CGRect(x: 18.0 - 3.5, y: 16.0 - 3.5, width: 7.0, height: 7.0))

  ctx.move(to: CGPoint(x: 6, y: 16))
  ctx.addLine(to: CGPoint(x: 10, y: 9))
  ctx.addLine(to: CGPoint(x: 15, y: 9))
  ctx.addLine(to: CGPoint(x: 18, y: 16))

  ctx.move(to: CGPoint(x: 10, y: 9))
  ctx.addLine(to: CGPoint(x: 13, y: 16))
  ctx.addLine(to: CGPoint(x: 6, y: 16))

  ctx.move(to: CGPoint(x: 14, y: 6))
  ctx.addLine(to: CGPoint(x: 17, y: 6))

  ctx.strokePath()
}

let args = CommandLine.arguments
let colorSpace = CGColorSpaceCreateDeviceRGB()

let iconSrc = loadImage(args[1])
let iconCtx = CGContext(
  data: nil,
  width: 1024,
  height: 1024,
  bitsPerComponent: 8,
  bytesPerRow: 0,
  space: colorSpace,
  bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
)!
iconCtx.setFillColor(red: 0x1A / 255.0, green: 0x73 / 255.0, blue: 0xE8 / 255.0, alpha: 1.0)
iconCtx.fill(CGRect(x: 0, y: 0, width: 1024, height: 1024))
iconCtx.draw(iconSrc, in: CGRect(x: 0, y: 0, width: 1024, height: 1024))
savePNG(iconCtx.makeImage()!, to: args[2])

let splashCtx = CGContext(
  data: nil,
  width: 400,
  height: 400,
  bitsPerComponent: 8,
  bytesPerRow: 0,
  space: colorSpace,
  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
)!
splashCtx.clear(CGRect(x: 0, y: 0, width: 400, height: 400))
splashCtx.translateBy(x: 0, y: 400)
splashCtx.scaleBy(x: 1, y: -1)
splashCtx.translateBy(x: 8, y: -4)
splashCtx.scaleBy(x: 16, y: 16)
drawBikeGlyph(in: splashCtx)
savePNG(splashCtx.makeImage()!, to: args[3])
SWIFT
