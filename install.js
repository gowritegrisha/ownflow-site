(() => {
  const download = document.querySelector("[data-cta-id=download-dmg]");
  const next = document.querySelector("[data-after]");
  download.addEventListener("click", () => {
    document.querySelector("[data-before]").hidden = true;
    next.hidden = false;
    document.body.classList.add("is-next");
    next.focus({ preventScroll: true });
  });
})();
