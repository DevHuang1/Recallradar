(() => {
  const KEY = "recallradar_app_v1";
  let lang = "en-SG";
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    if (raw && ["ms", "zh", "fil"].includes(raw.lang)) lang = raw.lang;
  } catch {}
  const page = document.body?.dataset?.status || "offline";
  const text = {
    ms: {
      lang: "ms",
      offline: ["Anda di luar talian", "Anda di luar talian", "Sambung ke internet dan cuba lagi. Imbasan yang disimpan kekal pada peranti ini.", "Buka RecallRadar"],
      notfound: ["Halaman tidak dijumpai", "Halaman tidak dijumpai", "Pautan itu tidak wujud. Semak alamat, atau mulakan semula dari pengimbas.", "Kembali ke RecallRadar"],
      server: ["Ada masalah", "Ada masalah", "Pelayan mengalami ralat. Cuba lagi sebentar lagi.", "Cuba lagi"],
    },
    zh: {
      lang: "zh-Hans",
      offline: ["你当前离线", "你当前离线", "连接互联网后重试。已保存的扫描仍保留在此设备上。", "打开 RecallRadar"],
      notfound: ["找不到页面", "找不到页面", "该链接不存在。请检查网址，或从扫描器重新开始。", "返回 RecallRadar"],
      server: ["出错了", "出错了", "服务器发生错误。请稍后再试。", "重试"],
    },
    fil: {
      lang: "fil",
      offline: ["Offline ka", "Offline ka", "Kumonekta sa internet at subukang muli. Mananatili sa device na ito ang mga naka-save na scan.", "Buksan ang RecallRadar"],
      notfound: ["Hindi mahanap ang page", "Hindi mahanap ang page", "Hindi umiiral ang link na iyon. Suriin ang address, o magsimulang muli mula sa scanner.", "Bumalik sa RecallRadar"],
      server: ["May problema", "May problema", "Nagkaroon ng error sa server. Subukang muli maya-maya.", "Subukan muli"],
    },
  }[lang];
  if (!text) return;
  const values = text[page] || text.offline;
  document.documentElement.lang = text.lang;
  document.title = `${values[0]} · RecallRadar`;
  const heading = document.querySelector(".status h1");
  const body = document.querySelector(".status p");
  const cta = document.querySelector(".status a");
  if (heading) heading.textContent = values[1];
  if (body) body.textContent = values[2];
  if (cta) cta.textContent = values[3];
})();
