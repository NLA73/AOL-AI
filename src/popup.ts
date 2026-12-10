interface PesanBanner {
    tipe: "UBAH_TEKS";
    teksBaru: string;
}

const tampilanPesan = document.getElementById("tampilan-pesan") as HTMLDivElement | null;
const btnKirim = document.getElementById("btn-kirim") as HTMLButtonElement | null;
const btnDashboard = document.getElementById("btn-dashboard") as HTMLButtonElement | null;

const ambilPesanAktif = async (): Promise<string> => {
    const hasil = await chrome.storage.local.get(["pesanUtama"]);
    return typeof hasil.pesanUtama === "string" && hasil.pesanUtama.length > 0
        ? hasil.pesanUtama
        : "TS Extension Aktif!";
};

const renderPopup = async (): Promise<void> => {
    const pesanAktif = await ambilPesanAktif();
    if (tampilanPesan) {
        tampilanPesan.textContent = pesanAktif;
    }
};

btnKirim?.addEventListener("click", async () => {
    const teksBaru = await ambilPesanAktif();
    const [tabAktif] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tabAktif?.id) {
        return;
    }

    const pesan: PesanBanner = {
        tipe: "UBAH_TEKS",
        teksBaru
    };

    await chrome.tabs.sendMessage(tabAktif.id, pesan);
});

btnDashboard?.addEventListener("click", async () => {
    const urlDashboard = chrome.runtime.getURL("dashboard.html");
    await chrome.tabs.create({ url: urlDashboard });
});

void renderPopup();