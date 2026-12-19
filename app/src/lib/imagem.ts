export function comprimirImagem(arquivo: File, maximo = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, maximo / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) return reject(new Error("Seu navegador não conseguiu processar a imagem."));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let qualidade = 0.85;
      let dados = canvas.toDataURL("image/jpeg", qualidade);
      while (dados.length > 1_500_000 && qualidade > 0.4) {
        qualidade -= 0.15;
        dados = canvas.toDataURL("image/jpeg", qualidade);
      }
      resolve(dados);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não consegui abrir essa imagem."));
    };
    img.src = url;
  });
}
