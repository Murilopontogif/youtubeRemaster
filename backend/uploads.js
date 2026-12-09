import multer from 'multer';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const uploadDirectory = process.env.UPLOAD_DIRECTORY || fileURLToPath(new URL('../uploads/', import.meta.url));
const imageExtensions = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'};
const extensions = {
  videoFile: {'video/mp4': 'mp4', 'video/webm': 'webm'},
  coverFile: imageExtensions,
  avatarFile: imageExtensions,
  bannerFile: imageExtensions
};
const storage = multer.diskStorage({
  destination(req, file, done) {
    try {
      mkdirSync(uploadDirectory, {recursive: true});
    } catch (error) {
      return done(error);
    }
    done(null, uploadDirectory);
  },
  filename(req, file, done) {
    done(null, randomUUID() + '.' + extensions[file.fieldname][file.mimetype]);
  }
});
const upload = multer({
  storage,
  limits: {fileSize: 100 * 1024 * 1024, files: 2, fields: 5},
  fileFilter(req, file, done) {
    if (!extensions[file.fieldname]?.[file.mimetype]) {
      return done(Object.assign(new Error('Use MP4 ou WebM para vídeo e JPG, PNG ou WebP para miniatura.'), {status: 400}));
    }
    done(null, true);
  }
});

function uploadFields(...names) {
 const parser = upload.fields(names.map(name => ({name,maxCount:1})));
 return (req,res,next) => parser(req, res, error => {
    if (error instanceof multer.MulterError) {
      error.status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      error.message = error.status === 413 ? 'Cada arquivo pode ter até 100 MB.' : 'Confira os arquivos e campos enviados.';
    }
    next(error);
  });
}
export const parseUpload = uploadFields('videoFile','coverFile');
export const parseChannelImages = uploadFields('avatarFile','bannerFile');

export async function removeUpload(url) {
  const match = /^\/uploads\/([a-f0-9-]{36}\.(?:mp4|webm|jpg|png|webp))$/.exec(url || '');
  if (match) await unlink(join(uploadDirectory, match[1])).catch(error => {
    if (error.code !== 'ENOENT') console.error('Falha ao remover arquivo:', error.message);
  });
}
