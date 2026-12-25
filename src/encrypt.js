'use strict';
const crypto = require('crypto');

// index.html 是公开的，拿到文件的人可以离线试密码；次数越高，每次试的代价越大。
// 次数写进密文，由页面读取，以后调整只改这里。
const PBKDF2_ITERATIONS = 600000;

/**
 * Encrypt a JS object with AES-256-GCM + PBKDF2 key derivation.
 * @param {object} data - The data to encrypt
 * @param {string} password - The encryption password
 * @returns {{ iterations: number, salt: string, iv: string, tag: string, data: string }} Base64-encoded payload
 */
function encrypt(data, password) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const json = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iterations: PBKDF2_ITERATIONS,
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

module.exports = { encrypt };
