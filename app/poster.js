// All shared images use a 1080 px artboard, independent of screen density.
export const gold = "#ffe09a";
export const lime = "#bcfa52";

export async function artwork(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

export async function poster(height, title) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = height;
  const c = canvas.getContext("2d");
  const [stadium, club] = await Promise.all([
    artwork("/estadio-arica.webp"), artwork("/club.webp"),
    document.fonts.load('800 64px "Barlow Condensed"'),
    document.fonts.load('italic 800 64px "Barlow Condensed"'),
    document.fonts.load('700 32px "DM Sans Variable"'),
  ]);
  const width = height * stadium.width / stadium.height;
  c.drawImage(stadium, (1080 - width) * .77, 0, width, height);
  const shade = c.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "#050e1cf5");
  shade.addColorStop(.36, "#06132888");
  shade.addColorStop(.82, "#050e1cf2");
  shade.addColorStop(1, "#050e1c");
  c.fillStyle = shade;
  c.fillRect(0, 0, 1080, height);

  function text(value, x, y, size, color = "#fff", max = 960, style = "display") {
    c.fillStyle = color;
    c.textAlign = "center";
    c.font = style === "body" ? '700 ' + size + 'px "DM Sans Variable"'
      : (style === "italic" ? "italic " : "") + '800 ' + size + 'px "Barlow Condensed"';
    c.fillText(value, x, y, max);
  }
  function box(color, x, y, width, height) {
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  }
  c.drawImage(club, 48, 22, 86, 86);
  text(title.toUpperCase(), 589, 83, 56, "#fff", 856, "italic");
  box("#ffffff40", 50, 126, 980, 2);
  return { canvas, c, box, text, club };
}

export function pngFile(canvas, name) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(new File([blob], name + ".png", {type:blob.type})) : reject(new Error()));
  });
}

export function downloadFile(file) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
