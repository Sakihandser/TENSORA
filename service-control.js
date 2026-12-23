'use strict';
// Port and access rules shared by server.js, automation-api.js and the service page.
const fs = require('node:fs/promises');
const {readFileSync} = require('node:fs');
const net = require('node:net');
const path = require('node:path');

// ------------------------------------------------------------------ ports
// Ports on which Chromium-based browsers refuse to open a page (ERR_UNSAFE_PORT).
const UNSAFE_PORTS = new Set([1,7,9,11,13,15,17,19,20,21,22,23,25,37,42,43,53,69,77,79,87,95,101,102,103,104,109,110,111,113,115,117,119,123,
  135,137,139,143,161,179,389,427,465,512,513,514,515,526,530,531,532,540,548,554,556,563,587,601,636,989,990,993,995,
  1719,1720,1723,2049,3659,4045,4190,5060,5061,6000,6566,6665,6666,6667,6668,6669,6679,6697,10080]);
const isUnsafePort = port => UNSAFE_PORTS.has(Number(port));
// Next candidate after `port` that a browser can open, or null at the end of the range.
function nextPort(port) {
  for (let next = port + 1; next <= 65535; next++) if (!UNSAFE_PORTS.has(next)) return next;
  return null;
}
// Tries to listen on the port for a moment. 'free' | 'in-use' | 'reserved' | 'blocked'
async function probePort(port, host = '127.0.0.1') {
  if (isUnsafePort(port)) return 'blocked';
  return new Promise(resolve => {
    const probe = net.createServer();
    probe.once('error', error => resolve(error.code === 'EACCES' ? 'reserved' : 'in-use'));
    probe.listen({port, host, exclusive:true}, () => probe.close(() => resolve('free')));
  });
}

// ---------------------------------------------------------- stored settings
// Start port of the desktop window and of the headless service, saved from the
// service page. Command line and environment settings take precedence.
const MODES = ['desktop', 'headless'];
const DEFAULT_PORTS = {desktop:5173, headless:5183};
const integer = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
function normalizeMode(raw) {
  const port = raw?.port === null || raw?.port === undefined || raw?.port === '' ? null : Number(raw.port);
  if (port !== null && !integer(port, 1024, 65535)) throw Error('端口须为 1024–65535 的整数。');
  if (port !== null && isUnsafePort(port)) throw Error(`浏览器禁止访问端口 ${port}，请选择其他端口。`);
  const portRange = raw?.portRange === null || raw?.portRange === undefined || raw?.portRange === '' ? 20 : Number(raw.portRange);
  if (!integer(portRange, 0, 1000)) throw Error('端口顺延范围须为 0–1000 的整数。');
  return {port, strictPort:Boolean(raw?.strictPort), portRange};
}
const normalizeConfig = raw => ({version:1, ...Object.fromEntries(MODES.map(mode => {
  try { return [mode, normalizeMode(raw?.[mode])]; } catch { return [mode, normalizeMode({})]; }
}))});
function readConfigSync(file) {
  try { return normalizeConfig(JSON.parse(readFileSync(file, 'utf8'))); } catch { return normalizeConfig({}); }
}
// Both forms use the same file. Re-read it after the previous write has committed.
let pendingSave = Promise.resolve();
function saveConfig(file, mode, settings) {
  const operation = pendingSave.then(() => writeConfig(file, mode, settings));
  pendingSave = operation.catch(() => {});
  return operation;
}
async function writeConfig(file, mode, settings) {
  if (!MODES.includes(mode)) throw Error('服务类型须为 desktop 或 headless。');
  const next = {...readConfigSync(file), [mode]:normalizeMode(settings)};
  await fs.mkdir(path.dirname(file), {recursive:true});
  const temporary = `${file}.${process.pid}.tmp`;
  try { await fs.writeFile(temporary, JSON.stringify(next, null, 2) + '\n', 'utf8'); await fs.rename(temporary, file); }
  finally { await fs.rm(temporary, {force:true}); }
  return next;
}
// Stored settings apply to the unnamed desktop / headless service only, and never
// override a port given on the command line or by the PORT variable. The launcher
// always passes PORT; TENSORA_PORT_SOURCE=default marks it as a mere suggestion.
function applyConfig(cli, config, {headless = false, env = process.env} = {}) {
  const suggested = cli.portSource === 'default' || cli.portSource === 'env' && env.TENSORA_PORT_SOURCE === 'default';
  if (!suggested || ![null, '', 'default', 'desktop'].includes(cli.instance)) return cli;
  const stored = config[headless ? 'headless' : 'desktop'];
  if (stored.port === null) return cli;
  const strictPort = cli.strictPort || stored.strictPort;
  return {...cli, port:stored.port, portSource:'config', strictPort,
    maxPortAttempts: strictPort ? 0 : cli.attemptsGiven ? cli.maxPortAttempts : stored.portRange};
}

// ------------------------------------------------------------------ access
// The service has no login: it is meant for the program window and for local
// scripts. Requests must address the loopback host, and pages of other web sites
// cannot call it. Additional page origins are listed with --allow-origin.
function parseOrigins(text) {
  return [...new Set(String(text || '').split(/[,\s]+/).filter(Boolean).map(entry => {
    if (entry === 'null' || entry === 'file') return 'null';
    let url;
    try { url = new URL(entry); } catch { throw Error(`页面来源无效：${entry}`); }
    if (!['http:', 'https:'].includes(url.protocol) || entry.replace(/\/$/, '').toLowerCase() !== url.origin) throw Error(`页面来源无效：${entry}（示例 http://localhost:3000）`);
    return url.origin;
  }))];
}
// {allowed} plus the foreign origin that has to be named in the CORS answer.
function checkAccess(request, allowedOrigins = []) {
  const {host, origin} = request.headers, port = request.socket.localPort;
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`, ...(port === 80 ? ['127.0.0.1', 'localhost'] : [])];
  if (!hosts.includes(String(host || '').toLowerCase())) return {allowed:false};
  if (origin !== undefined) {
    if (origin === `http://${host}`) return {allowed:true};
    return allowedOrigins.includes(origin) ? {allowed:true, origin} : {allowed:false};
  }
  const site = request.headers['sec-fetch-site'];
  if (site === 'cross-site' || site === 'same-site') {
    // Following a link to the program is fine; frames, images and scripts of other sites are not.
    const navigation = request.method === 'GET' && request.headers['sec-fetch-mode'] === 'navigate' && request.headers['sec-fetch-dest'] === 'document';
    return {allowed:navigation};
  }
  return {allowed:true};
}

module.exports = {UNSAFE_PORTS, isUnsafePort, nextPort, probePort, MODES, DEFAULT_PORTS, normalizeMode, normalizeConfig, readConfigSync, saveConfig,
  applyConfig, parseOrigins, checkAccess};
