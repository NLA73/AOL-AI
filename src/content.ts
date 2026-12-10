const buatBannerStatus = (teks: string): HTMLDivElement => {
    const box: HTMLDivElement = document.createElement("div");
    box.textContent = teks;
    box.style.position = "fixed";
    box.style.bottom = "16px";
    box.style.right = "16px";
    box.style.padding = "10px 14px";
    box.style.backgroundColor = "#0f172a";
    box.style.color = "#38bdf8";
    box.style.borderRadius = "8px";
    box.style.fontFamily = "sans-serif";
    box.style.fontSize = "13px";
    box.style.zIndex = "999999";
    return box;
};

const banner: HTMLDivElement = buatBannerStatus("TS Extension Aktif!");
document.body.appendChild(banner);