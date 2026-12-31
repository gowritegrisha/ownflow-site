(() => {
  const ua = navigator.userAgent;
  if (!(/iPhone|iPad|iPod|Android/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))) return;

  document.body.classList.add("handheld");
  document.addEventListener("DOMContentLoaded", () => {
    const address = document.querySelector("#mac-address");
    const status = document.querySelector(".mac-link [role=status]");
    document.querySelector(".mac-link button").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(address.textContent);
        status.textContent = "Download link copied.";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(address);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent = "Nothing was copied. Copy the address above.";
      }
    });
  });
})();
