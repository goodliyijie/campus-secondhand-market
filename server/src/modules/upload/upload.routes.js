// [AI-GENERATED] 本文件由 AI 生成，负责商品图片上传、文件头校验和落盘。
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { Router } from 'express';
import { config } from '../../config/index.js';
import { requireAuth } from '../../middleware/auth.js';
import { AppError, CODES } from '../../utils/errors.js';
import { ok } from '../../utils/response.js';

/**
 * 图片上传（商品发布/编辑使用）。
 *
 * 前端读取文件后以 dataURL 提交，后端二次校验 MIME、文件大小和文件头，
 * 仅接受 JPEG/PNG/WebP/GIF，并写入 server/uploads。这样不依赖额外上传中间件，
 * 同时保证实际落盘的是校验过的图片字节，而不是任意文件。
 */
const router = Router();
const DATA_URL_RE = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
const MIME_BY_EXTENSION = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif'
};

function detectImageExtension(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'png';
  }
  if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) {
    return 'gif';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

router.post('/image', requireAuth, express.json({ limit: '6mb' }), async (req, res, next) => {
  try {
    const raw = req.body?.dataUrl;
    if (typeof raw !== 'string' || !raw) {
      throw new AppError(400, CODES.INVALID_PARAMS, '请选择要上传的图片', { field: 'image' });
    }

    const match = raw.match(DATA_URL_RE);
    if (!match) {
      throw new AppError(422, CODES.ITEM_RULE_VIOLATION, '仅支持 JPG、PNG、WebP、GIF 图片', {
        field: 'image'
      });
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length) {
      throw new AppError(422, CODES.ITEM_RULE_VIOLATION, '图片内容为空', { field: 'image' });
    }
    if (buffer.length > config.uploadMaxBytes) {
      throw new AppError(413, CODES.INVALID_PARAMS, '单张图片不能超过 4MB', { field: 'image' });
    }

    const extension = detectImageExtension(buffer);
    if (!extension) {
      throw new AppError(422, CODES.ITEM_RULE_VIOLATION, '图片文件格式不正确', { field: 'image' });
    }

    await fs.mkdir(config.uploadsDir, { recursive: true });
    const filename = `item-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
    await fs.writeFile(path.join(config.uploadsDir, filename), buffer, { flag: 'wx' });

    return ok(
      res,
      {
        url: `/uploads/${filename}`,
        name: String(req.body?.filename || 'image').slice(0, 100),
        size: buffer.length,
        mime: MIME_BY_EXTENSION[extension]
      },
      '图片上传成功'
    );
  } catch (error) {
    next(error);
  }
});

export default router;
