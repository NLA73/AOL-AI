interface DataExtension {
    pesanUtama: string;
}

const inputPesan = document.getElementById("input-pesan") as HTMLInputElement | null;
const btnSimpan = document.getElementById("btn-simpan") as HTMLButtonElement | null;
const statusSimpan = document.getElementById("status-simpan") as HTMLDivElement | null;

const muatDataAwal = async (): Promise<void> => {
    const hasil = await chrome.storage.local.get(["pesanUtama"]);
    if (inputPesan && typeof hasil.pesanUtama === "string") {
        inputPesan.value = hasil.pesanUtama;
    }
};

btnSimpan?.addEventListener("click", async () => {
    if (!inputPesan) {
        return;
    }

    const data: DataExtension = {
        pesanUtama: inputPesan.value.trim() || "TS Extension Aktif!"
    };

    await chrome.storage.local.set(data);

    if (statusSimpan) {
        statusSimpan.textContent = `Tersimpan: "${data.pesanUtama}"`;
    }
});

void muatDataAwal();