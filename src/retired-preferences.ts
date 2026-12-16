try {
  localStorage.removeItem("fourier.review.theme");
} catch {
  // Storage may be unavailable on restricted origins.
}
