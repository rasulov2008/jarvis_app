// Необязательно: адрес бота. Если приложение открыто кнопкой из бота, адрес приходит сам (?api=...).
window.APP_CONFIG = {
  API_URL: "https://assistant-bot-gqij.onrender.com/",
  ALLOWED_API_HOSTS: ["https://assistant-bot-gqij.onrender.com/"],
};

window.resolveApiUrl = function (raw) {
  var cfg = window.APP_CONFIG || {};
  var candidate = String(raw || cfg.API_URL || "").trim().replace(/\/$/, "");
  if (!candidate) return "";
  var u;
  try { u = new URL(candidate); } catch (e) { return ""; }
  if (u.protocol !== "https:" || u.username || u.password) return "";
  var host = u.hostname.toLowerCase();
  var allowed = Array.isArray(cfg.ALLOWED_API_HOSTS)
    ? cfg.ALLOWED_API_HOSTS.map(function (h) { return String(h || "").trim().toLowerCase(); }).filter(Boolean)
    : [];
  if (!allowed.length && cfg.API_URL) {
    try { allowed = [new URL(cfg.API_URL).hostname.toLowerCase()]; } catch (e) {}
  }
  var ok = allowed.length
    ? allowed.some(function (h) { return h.indexOf("*.") === 0 ? host.endsWith(h.slice(1)) && host.length > h.length - 1 : host === h; })
    : (host.endsWith(".onrender.com") && host.length > ".onrender.com".length);
  return ok ? (u.origin + u.pathname).replace(/\/$/, "") : "";
};
