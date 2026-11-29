const giftImage = document.querySelector("#gift-image");
const giftImageMessage = document.querySelector("#gift-image-message");
const retryButton = document.querySelector("#gift-image-retry");

function showGiftImageError() {
  giftImage?.classList.remove("is-loading");
  if (giftImage) giftImage.hidden = true;
  if (giftImageMessage) giftImageMessage.hidden = false;
}

function loadGiftImage() {
  if (giftImage) giftImage.hidden = false;
  if (giftImageMessage) giftImageMessage.hidden = true;
  giftImage?.classList.add("is-loading");
}

giftImage?.addEventListener("load", () => {
  giftImage.classList.remove("is-loading");
});

giftImage?.addEventListener("error", showGiftImageError);

retryButton?.addEventListener("click", () => {
  if (!giftImage) return;
  loadGiftImage();
  const retryUrl = new URL(giftImage.src);
  retryUrl.searchParams.set("retry", String(Date.now()));
  giftImage.src = retryUrl.toString();
});

if (giftImage?.complete) {
  if (giftImage.naturalWidth > 0) {
    giftImage.classList.remove("is-loading");
  } else {
    showGiftImageError();
  }
} else {
  loadGiftImage();
}
