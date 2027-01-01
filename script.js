(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  let photo = null, photoUrl = null;
  let fotoAjuste = { zoom: 1, x: 0, y: 0, rot: 0 }
  let confirmarLimpeza = false;
  let confirmarDownload = false;
  let temporizadorDownload = null;

  function cancelarConfirmacaoDownload() {
    confirmarDownload = false;

    if (temporizadorDownload) {
      clearTimeout(temporizadorDownload);
      temporizadorDownload = null;
    }

    $('download').textContent = 'Gerar e baixar imagem PNG';
    $('downloadJpg').textContent = 'Baixar JPG';
    $('share').textContent = 'Compartilhar ficha';
  }
  const fields = ['name', 'rg', 'nickname', 'address', 'occurrence', 'article', 'dp', 'bopm', 'bopc', 'date'];
  const camposCompartilhados = ['occurrence', 'article', 'dp', 'bopm', 'bopc', 'date'];
  let fotoRascunho = null;
  let fichas = [{ dados: {}, foto: null, ajuste: { zoom: 1, x: 0, y: 0, rot: 0 }, fotoImg: null }];
  let fichaAtual = 0;
  let confirmarExclusao = false;

  function capturarFicha() {
    const dados = {};
    fields.forEach(id => dados[id] = $(id).value);
    return {
      dados,
      foto: fotoRascunho,
      ajuste: { ...fotoAjuste },
      fotoImg: photo
    };
  }

  function renderizarAbas() {
    const bar = $('fichasBar');
    bar.innerHTML = '';

    fichas.forEach((ficha, i) => {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'ficha-aba' + (i === fichaAtual ? ' ativa' : '');

      const nome = i === fichaAtual
        ? $('name').value.trim()
        : (ficha.dados.name || '').trim();
      const primeiroNome = nome.split(/\s+/)[0].toUpperCase().slice(0, 12);

      botao.textContent = primeiroNome
        ? `Preso ${i + 1} · ${primeiroNome}`
        : `Preso ${i + 1}`;

      botao.addEventListener('click', () => trocarFicha(i));
      bar.appendChild(botao);
    });
  }

  function aplicarFicha(i) {
    fichaAtual = i;
    confirmarExclusao = false;
    $('excluirFicha').textContent = 'Excluir esta ficha';
    cancelarConfirmacaoDownload();

    const ficha = fichas[i];
    fields.forEach(id => $(id).value = ficha.dados[id] || '');
    if (!$('date').value) preencherDataAtual();

    fotoRascunho = ficha.foto;
    fotoAjuste = { ...ficha.ajuste };
    $('photoZoom').value = Math.round(fotoAjuste.zoom * 100);
    $('photoX').value = fotoAjuste.x;
    $('photoY').value = fotoAjuste.y;
    $('photo').value = '';
    $('cameraPhoto').value = '';

    if (ficha.fotoImg) {
      photo = ficha.fotoImg;
      renderizarAbas();
      draw();
    } else if (ficha.foto) {
      photo = null;
      renderizarAbas();
      draw();
      const img = new Image();
      img.onload = () => {
        ficha.fotoImg = img;
        if (fichaAtual === i) {
          photo = img;
          draw();
        }
      };
      img.src = ficha.foto;
    } else {
      photo = null;
      renderizarAbas();
      draw();
    }

    salvarRascunho();
  }

  function trocarFicha(i) {
    if (i === fichaAtual) return;
    fichas[fichaAtual] = capturarFicha();
    aplicarFicha(i);
    $('status').textContent = `Ficha do Preso ${i + 1} aberta.`;
  }

  $('novaFicha').addEventListener('click', () => {
    fichas[fichaAtual] = capturarFicha();

    const dados = {};
    camposCompartilhados.forEach(id => dados[id] = $(id).value);

    fichas.push({
      dados,
      foto: null,
      ajuste: { zoom: 1, x: 0, y: 0, rot: 0 },
      fotoImg: null
    });

    aplicarFicha(fichas.length - 1);
    $('status').textContent =
      `Ficha do Preso ${fichas.length} criada com os dados da ocorrência copiados.`;
  });

  $('aplicarTodas').addEventListener('click', () => {
    fichas[fichaAtual] = capturarFicha();

    fichas.forEach(ficha => {
      camposCompartilhados.forEach(id => ficha.dados[id] = $(id).value);
    });

    salvarRascunho();
    $('status').textContent =
      'Dados da ocorrência desta ficha aplicados a todas as fichas.';
  });

  $('excluirFicha').addEventListener('click', () => {
    if (fichas.length === 1) {
      $('status').textContent = 'Só há uma ficha. Use Limpar para apagar tudo.';
      return;
    }

    if (!confirmarExclusao) {
      confirmarExclusao = true;
      $('excluirFicha').textContent = 'Confirmar exclusão';
      $('status').textContent =
        `Toque novamente para excluir a ficha do Preso ${fichaAtual + 1}.`;
      setTimeout(() => {
        confirmarExclusao = false;
        $('excluirFicha').textContent = 'Excluir esta ficha';
      }, 4000);
      return;
    }

    fichas.splice(fichaAtual, 1);
    aplicarFicha(Math.min(fichaAtual, fichas.length - 1));
    $('status').textContent = 'Ficha excluída.';
  });
  const CHAVE_RASCUNHO = 'qualificacao_rascunho_v1';
  const CHAVE_APAGAR_RASCUNHO = 'qualificacao_apagar_rascunho';
  const PRAZO_RASCUNHO = 24 * 60 * 60 * 1000;

  function salvarRascunho(imediato) {
  if (!imediato) { clearTimeout(salvarRascunho._t); salvarRascunho._t = setTimeout(() => salvarRascunho(true), 600); return; }
    fichas[fichaAtual] = capturarFicha();

    const registro = {
      salvoEm: Date.now(),
      fichas: fichas.map(ficha => ({
        dados: ficha.dados,
        foto: ficha.foto,
        ajuste: ficha.ajuste
      })),
      atual: fichaAtual,
      dados: fichas[fichaAtual].dados,
      foto: fotoRascunho,
      ajuste: fotoAjuste
    };

    try {
      localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(registro));
    } catch (erro) {
      try {
        const semFotos = {
          ...registro,
          foto: null,
          fichas: registro.fichas.map(ficha => ({ ...ficha, foto: null }))
        };
        localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(semFotos));
$('status').textContent = '⚠ Armazenamento cheio: rascunho salvo SEM as fotos. Gere as fichas agora.';
      } catch (erro2) {
        // Se o navegador bloquear o armazenamento, a ficha continua funcionando.
      }
    }
  }

  function prepararFotoRascunho(img) {
    const maximo = 1200;
    const escala = Math.min(1, maximo / Math.max(img.naturalWidth, img.naturalHeight));
    const largura = Math.max(1, Math.round(img.naturalWidth * escala));
    const altura = Math.max(1, Math.round(img.naturalHeight * escala));
    const temporario = document.createElement('canvas');

    temporario.width = largura;
    temporario.height = altura;

    const contexto = temporario.getContext('2d');
    contexto.fillStyle = '#fff';
    contexto.fillRect(0, 0, largura, altura);
    contexto.drawImage(img, 0, 0, largura, altura);

    return temporario.toDataURL('image/jpeg', .85);
  }


  function apagarRascunho() {
    try {
      localStorage.removeItem(CHAVE_RASCUNHO);
    } catch (erro) {
      // Nada a fazer se o armazenamento estiver bloqueado.
    }
  }

  function restaurarRascunho() {
    try {
      const apagarAutomatico =
        localStorage.getItem(CHAVE_APAGAR_RASCUNHO) !== '0';
      $('autoDeleteDraft').checked = apagarAutomatico;

      const bruto = localStorage.getItem(CHAVE_RASCUNHO);
      if (!bruto) return false;

      const rascunho = JSON.parse(bruto);
      const expirado =
        !rascunho.salvoEm ||
        Date.now() - rascunho.salvoEm > PRAZO_RASCUNHO;

      if (apagarAutomatico && expirado) {
        apagarRascunho();
        return false;
      }

      if (Array.isArray(rascunho.fichas) && rascunho.fichas.length) {
        fichas = rascunho.fichas.map(ficha => ({
          dados: ficha.dados || {},
          foto: ficha.foto || null,
          ajuste: ficha.ajuste || { zoom: 1, x: 0, y: 0, rot: 0 },
          fotoImg: null
        }));

        const atual = Math.min(
          Math.max(Number(rascunho.atual) || 0, 0),
          fichas.length - 1
        );

        aplicarFicha(atual);
        return true;
      }

      fields.forEach(id => {
        if (rascunho.dados && typeof rascunho.dados[id] === 'string') {
          $(id).value = rascunho.dados[id];
        }
      });

      if (rascunho.ajuste && typeof rascunho.ajuste === 'object') {
        fotoAjuste = {
          zoom: Number(rascunho.ajuste.zoom) || 1,
          x: Number(rascunho.ajuste.x) || 0,
          y: Number(rascunho.ajuste.y) || 0,
          rot: Number(rascunho.ajuste.rot) || 0
        };
        $('photoZoom').value = Math.round(fotoAjuste.zoom * 100);
        $('photoX').value = fotoAjuste.x;
        $('photoY').value = fotoAjuste.y;
      }


      if (typeof rascunho.foto === 'string' && rascunho.foto) {
        fotoRascunho = rascunho.foto;
        const img = new Image();
        img.onload = () => {
          photo = img;
          draw();
        };
        img.src = fotoRascunho;
      }

      return true;
    } catch (erro) {
      return false;
    }
  }

  const CHAVE_TEMA = 'qualificacao_tema';

function aplicarTema(noturno) {
  document.body.classList.toggle('dark', noturno);
  $('temaBtn').textContent = noturno ? 'Modo claro' : 'Modo noturno';
}

let temaSalvo = null;
try {
  temaSalvo = localStorage.getItem(CHAVE_TEMA);
} catch (erro) {}

aplicarTema(
  temaSalvo
    ? temaSalvo === 'noturno'
    : window.matchMedia('(prefers-color-scheme: dark)').matches
);

$('temaBtn').addEventListener('click', () => {
  const noturno = !document.body.classList.contains('dark');
  aplicarTema(noturno);
  try {
    localStorage.setItem(CHAVE_TEMA, noturno ? 'noturno' : 'claro');
  } catch (erro) {}
});

  function preencherDataAtual() {
    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = String(hoje.getMonth() + 1).padStart(2, '0');
    const dia = String(hoje.getDate()).padStart(2, '0');
    $('date').value = `${ano}-${mes}-${dia}`;
  }

  function mascaraRG(valor) {
    const digitos = String(valor || '')
      .toUpperCase()
      .replace(/[^0-9X]/g, '')
      .slice(0, 9);

    if (digitos.length <= 6) {
      return digitos;
    }

    const corpo = digitos.slice(0, -1);
    const verificador = digitos.slice(-1);
    const corpoFormatado = corpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

    return `${corpoFormatado}-${verificador}`;
  }

  function pendenciasFicha() {
    const pendencias = [];

    if (!photo) pendencias.push('Fotografia');
    if (!$('name').value.trim()) pendencias.push('Nome completo');

    const rgDigitos = $('rg').value.replace(/[^0-9X]/gi, '');
    if (!rgDigitos) {
      pendencias.push('RG');
    } else if (rgDigitos.length < 7) {
      pendencias.push('RG incompleto');
    }

    if (!$('occurrence').value.trim()) pendencias.push('Ocorrência');
    if (!$('article').value.trim()) pendencias.push('Artigo');
    if (!$('dp').value.trim()) pendencias.push('DP');
    if (!$('date').value) pendencias.push('Data');

    return pendencias;
  }

  function atualizarConferencia() {
    const pendencias = pendenciasFicha();
    const check = $('check');

    if (!pendencias.length) {
      check.className = 'check ok';
      check.innerHTML = '<strong>Conferência:</strong> ficha completa.';
      return pendencias;
    }

    check.className = 'check warn';
    check.innerHTML =
      '<strong>Conferência — falta preencher:</strong><ul>' +
      pendencias.map(item => `<li>${item}</li>`).join('') +
      '</ul>';

    return pendencias;
  }

  function value(id) {
    const v = $(id).value.trim();
    if (id === 'date' && v) {
      const [y, m, d] = v.split('-');
      return `${d}/${m}/${y}`;
    }
    return v ? v.toLocaleUpperCase('pt-BR') : '—';
  }

  function draw() {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 1200, 1650);

    const photoArea = { x: 0, y: 0, w: 1200, h: 900 };
    $('photoAdjust').hidden = !photo;
    if (photo) {
      const girada = fotoAjuste.rot % 180 !== 0;
      const larguraBase = girada ? photo.height : photo.width;
      const alturaBase = girada ? photo.width : photo.height;
      const scale = Math.max(photoArea.w / larguraBase, photoArea.h / alturaBase) * fotoAjuste.zoom;
      const w = photo.width * scale, h = photo.height * scale;
      const larguraFinal = girada ? h : w;
      const alturaFinal = girada ? w : h;
      const deslocX = fotoAjuste.x / 100 * Math.max(0, (larguraFinal - photoArea.w) / 2);
      const deslocY = fotoAjuste.y / 100 * Math.max(0, (alturaFinal - photoArea.h) / 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(photoArea.x, photoArea.y, photoArea.w, photoArea.h);
      ctx.clip();
      ctx.translate(photoArea.x + photoArea.w / 2 + deslocX, photoArea.y + photoArea.h / 2 + deslocY);
      ctx.rotate(fotoAjuste.rot * Math.PI / 180);
      ctx.drawImage(photo, -w / 2, -h / 2, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(photoArea.x, photoArea.y, photoArea.w, photoArea.h);
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.font = 'bold 38px Arial';
      ctx.fillText('FOTOGRAFIA', 600, 455);
      ctx.textAlign = 'left';
    }

    const left = 24, right = 1175;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 900, 1200, 510);
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'left';

    function linhasDoCampo(val, labelX, valueX, lineEnd, fontSize, maxLines) {
      ctx.font = `${fontSize}px Arial`;

      const lines = [];
      let current = '';
      let currentX = valueX;
      let maxWidth = lineEnd - valueX - 8;

      const palavras = [];
      for (const bruta of String(val).split(/\s+/)) {
        let resto = bruta;
        while (resto && ctx.measureText(resto).width > lineEnd - labelX - 8) {
          let corte = resto.length;
          while (corte > 1 && ctx.measureText(resto.slice(0, corte)).width > lineEnd - labelX - 8) corte--;
          palavras.push(resto.slice(0, corte));
          resto = resto.slice(corte);
        }
        if (resto) palavras.push(resto);
      }
      for (const word of palavras) {
        const test = current ? current + ' ' + word : word;

        if (ctx.measureText(test).width > maxWidth && current) {
          lines.push({ text: current, x: currentX });
          current = word;
          currentX = labelX;
          maxWidth = lineEnd - labelX - 8;
        } else {
          current = test;
        }
      }

      if (current) lines.push({ text: current, x: currentX });

      if (lines.length > maxLines) {
        const cortadas = lines.slice(0, maxLines);
        let last = cortadas[maxLines - 1].text;
        const larguraUltima = lineEnd - cortadas[maxLines - 1].x - 8;

        while (ctx.measureText(last + '…').width > larguraUltima && last.length) {
          last = last.slice(0, -1);
        }

        cortadas[maxLines - 1].text = last + '…';
        return cortadas;
      }

      return lines;
    }

    function field(label, val, labelX, valueX, lineEnd, y, fontSize = 42, maxLines = 1) {
  ctx.font = `bold ${fontSize}px Arial`;
  ctx.fillText(label, labelX, y);

  let tamanho = fontSize;
  if (maxLines === 1) {
    ctx.font = `${tamanho}px Arial`;
    while (tamanho > 24 && ctx.measureText(val).width > lineEnd - valueX - 8) {
      tamanho -= 2;
      ctx.font = `${tamanho}px Arial`;
    }
  }

  const lines = linhasDoCampo(val, labelX, valueX, lineEnd, tamanho, maxLines);

  ctx.font = `${tamanho}px Arial`;
      lines.forEach((line, i) => {
        ctx.fillText(line.text, line.x, y + i * espacamento);
      });

      ctx.beginPath();
      ctx.lineWidth = 2.5;

      const lineY = y + (lines.length - 1) * espacamento + 9;
      const startX = lines.length > 1 ? labelX : valueX;

      ctx.moveTo(startX - 4, lineY);
      ctx.lineTo(lineEnd, lineY);
      ctx.stroke();

      return lines.length;
    }

    const linhasEnd = linhasDoCampo(value('address'), left, 180, right, 40, 2).length;
    const linhasOcorrencia = linhasDoCampo(value('occurrence'), left, 350, right, 40, 2).length;
    const espacamento = (1350 - 970) / (5 + (linhasEnd - 1) + (linhasOcorrencia - 1));

    let y = 970;
    field('NOME:', value('name'), left, 190, right, y, 42);
    y += espacamento;
    field('RG:', value('rg'), left, 105, 500, y, 40);
    field('VULGO:', value('nickname'), 520, 700, right, y, 40);
    y += espacamento;
    field('END.:', value('address'), left, 180, right, y, 40, 2);
    y += espacamento * linhasEnd;
    field('OCORRÊNCIA:', value('occurrence'), left, 350, right, y, 40, 2);
    y += espacamento * linhasOcorrencia;
    field('ART.:', value('article'), left, 145, 500, y, 40);
    field('DP:', value('dp'), 520, 600, right, y, 40);
    y += espacamento;
    field('BOPM:', value('bopm'), left, 150, 330, y, 34);
    field('BOPC:', value('bopc'), 350, 475, 770, y, 34);
    field('DATA:', value('date'), 790, 900, right, y, 34);
    atualizarConferencia();
  }

  function carregarFoto(file) {
    cancelarConfirmacaoDownload();
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      $('status').textContent = 'Selecione um arquivo de imagem válido.';
      return;
    }
    if (photoUrl) {
      URL.revokeObjectURL(photoUrl);
      photoUrl = null;
    }
    const img = new Image();
    photoUrl = URL.createObjectURL(file);
    img.onload = () => {
      photo = img;
      fichas[fichaAtual].fotoImg = img;
      fotoAjuste = { zoom: 1, x: 0, y: 0, rot: 0 };
      $('photoZoom').value = 100;
      $('photoX').value = 0;
      $('photoY').value = 0;
      fotoRascunho = prepararFotoRascunho(img);
      salvarRascunho();
      draw();
      $('status').textContent = 'Fotografia carregada e salva no rascunho deste aparelho.';
    };
    img.onerror = () => {
      photo = null;
      fotoRascunho = null;
      fotoAjuste = { zoom: 1, x: 0, y: 0, rot: 0 };
      $('photoZoom').value = 100;
      $('photoX').value = 0;
      $('photoY').value = 0;
      salvarRascunho();
      draw();
      $('status').textContent = 'Não foi possível abrir essa imagem. Tente outro arquivo JPG ou PNG.';
    };
    img.src = photoUrl;
  }

  $('openCamera').addEventListener('click', () => $('cameraPhoto').click());
  $('openGallery').addEventListener('click', () => $('photo').click());
  $('photo').addEventListener('change', e => carregarFoto(e.target.files[0]));
  $('cameraPhoto').addEventListener('change', e => carregarFoto(e.target.files[0]));

  function aplicarAjusteFoto() {
    fotoAjuste = {
      zoom: Number($('photoZoom').value) / 100,
      x: Number($('photoX').value),
      y: Number($('photoY').value),
      rot: fotoAjuste.rot
    };
    cancelarConfirmacaoDownload();
    salvarRascunho();
    draw();
  }

  ['photoZoom', 'photoX', 'photoY'].forEach(id =>
    $(id).addEventListener('input', aplicarAjusteFoto)
  );

  $('photoCenter').addEventListener('click', () => {
    $('photoZoom').value = 100;
    $('photoX').value = 0;
    $('photoY').value = 0;
    fotoAjuste.rot = 0;
    aplicarAjusteFoto();
  });



  let fotoOriginalAntesFundo = null;
  let segmentador = null;

  async function carregarSegmentador() {
    if (segmentador) return segmentador;
    const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
    const fileset = await vision.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
    );
    segmentador = await vision.ImageSegmenter.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
        delegate: 'GPU'
      },
      runningMode: 'IMAGE',
      outputCategoryMask: true,
      outputConfidenceMasks: false
    });
    return segmentador;
  }

  async function fundoBrancoFoto() {
    if (!photo) { $('status').textContent = 'Carregue uma fotografia primeiro.'; return; }
    $('status').textContent = 'Recortando a pessoa e deixando o fundo branco...';
    try {
      const seg = await carregarSegmentador();
      const resultado = seg.segment(photo);
      const mascaraCat = resultado.categoryMask;
      const mw = mascaraCat.width, mh = mascaraCat.height;
      const categorias = mascaraCat.getAsUint8Array();
      const w = photo.width, h = photo.height;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(photo, 0, 0, w, h);
      const mascaraPequena = document.createElement('canvas');
      mascaraPequena.width = mw; mascaraPequena.height = mh;
      const mpctx = mascaraPequena.getContext('2d');
      const dadosPequena = mpctx.createImageData(mw, mh);
      for (let i = 0; i < mw * mh; i++) {
        const pessoa = categorias[i] !== 0;
        dadosPequena.data[i * 4] = 255;
        dadosPequena.data[i * 4 + 1] = 255;
        dadosPequena.data[i * 4 + 2] = 255;
        dadosPequena.data[i * 4 + 3] = pessoa ? 255 : 0;
      }
      mpctx.putImageData(dadosPequena, 0, 0);
      const mascara = document.createElement('canvas');
      mascara.width = w; mascara.height = h;
      const mctx = mascara.getContext('2d');
      mctx.imageSmoothingEnabled = true;
      mctx.imageSmoothingQuality = 'high';
      mctx.filter = 'blur(2px)';
      mctx.drawImage(mascaraPequena, 0, 0, w, h);
      const pessoaCanvas = document.createElement('canvas');
      pessoaCanvas.width = w; pessoaCanvas.height = h;
      const pctx = pessoaCanvas.getContext('2d');
      pctx.drawImage(photo, 0, 0, w, h);
      pctx.globalCompositeOperation = 'destination-in';
      pctx.drawImage(mascara, 0, 0);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(pessoaCanvas, 0, 0);
      resultado.close();
      fotoOriginalAntesFundo = photo;
      const nova = new Image();
      nova.onload = () => {
        photo = nova;
        fichas[fichaAtual].fotoImg = nova;
        fotoRascunho = prepararFotoRascunho(nova);
        $('photoDesfazerFundo').hidden = false;
        salvarRascunho();
        draw();
        $('status').textContent = 'Fundo branco pronto. Se recortou errado, toque em Desfazer fundo.';
      };
      nova.src = c.toDataURL('image/jpeg', .94);
    } catch (e) {
      segmentador = null;
      $('status').textContent = 'Não consegui recortar. Confira a internet na primeira vez e tente de novo.';
    }
  }

  $('photoFundoBranco').addEventListener('click', fundoBrancoFoto);
  $('photoDesfazerFundo').addEventListener('click', () => {
    if (!fotoOriginalAntesFundo) return;
    photo = fotoOriginalAntesFundo;
    fichas[fichaAtual].fotoImg = photo;
    fotoOriginalAntesFundo = null;
    $('photoDesfazerFundo').hidden = true;
    fotoRascunho = prepararFotoRascunho(photo);
    salvarRascunho();
    draw();
    $('status').textContent = 'Foto original restaurada.';
  });

  $('photoRotate').addEventListener('click', () => {
    fotoAjuste.rot = (fotoAjuste.rot + 90) % 360;
    cancelarConfirmacaoDownload();
    salvarRascunho();
    draw();
  });

  const ARTIGO_POR_NATUREZA = {
    'TRÁFICO DE DROGAS': 'ART. 33 DA LEI 11.343/06', 'ROUBO': 'ART. 157 DO CP', 'ROUBO QUALIFICADO': 'ART. 157, § 2º DO CP',
    'FURTO': 'ART. 155 DO CP', 'FURTO QUALIFICADO': 'ART. 155, § 4º DO CP', 'RECEPTAÇÃO': 'ART. 180 DO CP',
    'PORTE ILEGAL DE ARMA DE FOGO': 'ART. 14 DA LEI 10.826/03', 'POSSE IRREGULAR DE ARMA DE FOGO': 'ART. 12 DA LEI 10.826/03',
    'HOMICÍDIO': 'ART. 121 DO CP', 'LATROCÍNIO': 'ART. 157, § 3º DO CP', 'LESÃO CORPORAL': 'ART. 129 DO CP',
    'AMEAÇA': 'ART. 147 DO CP', 'DANO': 'ART. 163 DO CP', 'ESTELIONATO': 'ART. 171 DO CP',
    'DESACATO': 'ART. 331 DO CP', 'RESISTÊNCIA': 'ART. 329 DO CP', 'DESOBEDIÊNCIA': 'ART. 330 DO CP',
    'PORTE DE DROGAS PARA CONSUMO': 'ART. 28 DA LEI 11.343/06', 'ASSOCIAÇÃO PARA O TRÁFICO': 'ART. 35 DA LEI 11.343/06',
    'EXTORSÃO': 'ART. 158 DO CP', 'ESTUPRO': 'ART. 213 DO CP'
  };

  fields.forEach(id => $(id).addEventListener('input', () => {
    cancelarConfirmacaoDownload();

    if (id === 'occurrence') {
      const artigo = ARTIGO_POR_NATUREZA[String($(id).value || '').trim().toUpperCase()];
      const atual = String($('article').value || '').trim().toUpperCase();
      if (artigo && (!atual || Object.values(ARTIGO_POR_NATUREZA).includes(atual))) $('article').value = artigo;
    }
    if (id === 'rg') {
      $(id).value = mascaraRG($(id).value);
    }
    if (id === 'name') renderizarAbas();

    salvarRascunho();
    draw();
  }));

  $('autoDeleteDraft').addEventListener('change', e => {
    try {
      localStorage.setItem(
        CHAVE_APAGAR_RASCUNHO,
        e.target.checked ? '1' : '0'
      );
    } catch (erro) {
      // A escolha vale só nesta abertura se o armazenamento estiver bloqueado.
    }

    salvarRascunho();
    $('status').textContent = e.target.checked
      ? 'O rascunho será apagado automaticamente após 24 horas.'
      : 'O rascunho só será apagado quando você tocar em Limpar.';
  });

  const CHAVE_DPS = 'qualificacao_dps_usados';

  const DPS_AREA = [
  '1º DP DE OSASCO', '2º DP DE OSASCO', '3º DP DE OSASCO', '4º DP DE OSASCO', '5º DP DE OSASCO', '6º DP DE OSASCO', '7º DP DE OSASCO', '8º DP DE OSASCO', '9º DP DE OSASCO', '10º DP DE OSASCO', 'DELEGACIA SECCIONAL DE OSASCO', 'DISE DE OSASCO', 'DELEGACIA DA MULHER DE OSASCO', 'DELEGACIA DO IDOSO DE OSASCO', '1º DP DE BARUERI', 'DP DE ALPHAVILLE - BARUERI', 'DP CENTRAL DE BARUERI', 'DP DE JANDIRA', 'DP DE ITAPEVI', 'DP DE SANTANA DE PARNAÍBA', 'DP DE PIRAPORA DO BOM JESUS', '1ª DELEGACIA DE ITAPECERICA DA SERRA', 'DP DO JACIRA - ITAPECERICA DA SERRA', 'DP DE JUQUITIBA', 'DP DE SÃO LOURENÇO DA SERRA', 'DP DE EMBU-GUAÇU', '1º DP DE CARAPICUÍBA', '2º DP DE CARAPICUÍBA', '3º DP DE CARAPICUÍBA', 'DELEGACIA SECCIONAL DE CARAPICUÍBA', 'DELEGACIA DA MULHER DE CARAPICUÍBA', 'DELEGACIA DE COTIA', '2º DP DE COTIA', 'DELEGACIA DA MULHER DE COTIA', '1º DP DE CAUCAIA DO ALTO - COTIA', 'DELEGACIA CENTRAL DE EMBU DAS ARTES', '1º DP DE EMBU DAS ARTES', 'DELEGACIA DA MULHER DE EMBU DAS ARTES', 'DELEGACIA SECCIONAL DE TABOÃO DA SERRA', '1º DP DE TABOÃO DA SERRA', '2º DP DE TABOÃO DA SERRA', 'DELEGACIA DA MULHER DE TABOÃO DA SERRA', 'DELEGACIA DO MEIO AMBIENTE DE TABOÃO DA SERRA', 'DENARC DE TABOÃO DA SERRA', 'DELEGACIA DO IDOSO DE TABOÃO DA SERRA'
];

  function lerDpsUsados() {
    try {
      const lista = JSON.parse(localStorage.getItem(CHAVE_DPS) || '[]');
      return Array.isArray(lista) ? lista.filter(item => typeof item === 'string') : [];
    } catch (erro) {
      return [];
    }
  }

  function guardarDpUsado() {
    const valor = $('dp').value.trim().toUpperCase();
    if (!valor) return;

    const lista = lerDpsUsados().filter(item => item !== valor);
    lista.unshift(valor);

    try {
      localStorage.setItem(CHAVE_DPS, JSON.stringify(lista.slice(0, 12)));
    } catch (erro) {
      // Sem armazenamento, a lista só não aprende neste aparelho.
    }
  }

  function renderizarListaDps() {
  const caixa = $('dpLista');
  const usados = lerDpsUsados();
  caixa.innerHTML = '';

  function titulo(texto) {
    const div = document.createElement('div');
    div.className = 'lista-titulo';
    div.textContent = texto;
    caixa.appendChild(div);
  }

  function item(valor, removivel) {
    const linha = document.createElement('div');
    linha.className = 'lista-item';

    const escolher = document.createElement('button');
    escolher.type = 'button';
    escolher.className = 'lista-valor';
    escolher.textContent = valor;
    escolher.addEventListener('click', () => {
      $('dp').value = valor;
      caixa.hidden = true;
      $('dp').dispatchEvent(new Event('input', { bubbles: true }));
    });
    linha.appendChild(escolher);

    if (removivel) {
      const remover = document.createElement('button');
      remover.type = 'button';
      remover.className = 'lista-remover';
      remover.textContent = '✕';
      remover.setAttribute('aria-label', 'Remover ' + valor);
      remover.addEventListener('click', () => {
        const nova = lerDpsUsados().filter(dp => dp !== valor);
        try {
          localStorage.setItem(CHAVE_DPS, JSON.stringify(nova));
        } catch (erro) {}
        renderizarListaDps();
      });
      linha.appendChild(remover);
    }

    caixa.appendChild(linha);
  }

  if (usados.length) {
    titulo('Já usados');
    usados.forEach(valor => item(valor, true));
  }

  titulo('DPs da área do CPA/M-8');
  DPS_AREA
    .filter(valor => !usados.includes(valor))
    .forEach(valor => item(valor, false));
}

const CHAVE_ARTIGOS = 'qualificacao_artigos_usados';
const ARTIGOS_COMUNS = [
  'ART. 33 DA LEI 11.343/06',
  'ART. 35 DA LEI 11.343/06',
  'ART. 28 DA LEI 11.343/06',
  'ART. 14 DA LEI 10.826/03',
  'ART. 16 DA LEI 10.826/03',
  'ART. 12 DA LEI 10.826/03',
  'ART. 157 DO CP',
  'ART. 155 DO CP',
  'ART. 180 DO CP',
  'ART. 171 DO CP',
  'ART. 163 DO CP',
  'ART. 121 DO CP',
  'ART. 129 DO CP',
  'ART. 147 DO CP',
  'ART. 329 DO CP',
  'ART. 330 DO CP',
  'ART. 331 DO CP',
  'ART. 306 DO CTB',
  'ART. 309 DO CTB',
  'ART. 311 DO CTB'
];

function lerArtigosUsados() {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE_ARTIGOS) || '[]');
    return Array.isArray(lista) ? lista.filter(item => typeof item === 'string') : [];
  } catch (erro) {
    return [];
  }
}

function guardarArtigoUsado() {
  const valor = $('article').value.trim().toUpperCase();
  if (!valor) return;

  const lista = lerArtigosUsados().filter(item => item !== valor);
  lista.unshift(valor);

  try {
    localStorage.setItem(CHAVE_ARTIGOS, JSON.stringify(lista.slice(0, 12)));
  } catch (erro) {
    // Sem armazenamento, a lista só não aprende neste aparelho.
  }
}

function renderizarListaArtigos() {
  const caixa = $('artigoLista');
  const usados = lerArtigosUsados();
  caixa.innerHTML = '';

  function titulo(texto) {
    const div = document.createElement('div');
    div.className = 'lista-titulo';
    div.textContent = texto;
    caixa.appendChild(div);
  }

  function item(valor, removivel) {
    const linha = document.createElement('div');
    linha.className = 'lista-item';

    const escolher = document.createElement('button');
    escolher.type = 'button';
    escolher.className = 'lista-valor';
    escolher.textContent = valor;
    escolher.addEventListener('click', () => {
      $('article').value = valor;
      caixa.hidden = true;
      $('article').dispatchEvent(new Event('input', { bubbles: true }));
    });
    linha.appendChild(escolher);

    if (removivel) {
      const remover = document.createElement('button');
      remover.type = 'button';
      remover.className = 'lista-remover';
      remover.textContent = '✕';
      remover.setAttribute('aria-label', 'Remover ' + valor);
      remover.addEventListener('click', () => {
        const nova = lerArtigosUsados().filter(artigo => artigo !== valor);
        try {
          localStorage.setItem(CHAVE_ARTIGOS, JSON.stringify(nova));
        } catch (erro) {}
        renderizarListaArtigos();
      });
      linha.appendChild(remover);
    }

    caixa.appendChild(linha);
  }

  if (usados.length) {
    titulo('Já usados');
    usados.forEach(valor => item(valor, true));
  }

  titulo('Artigos mais comuns');
  ARTIGOS_COMUNS
    .filter(valor => !usados.includes(valor))
    .forEach(valor => item(valor, false));
}

$('artigoListaBtn').addEventListener('click', () => {
  const caixa = $('artigoLista');
  $('dpLista').hidden = true;
  caixa.hidden = !caixa.hidden;
  if (!caixa.hidden) renderizarListaArtigos();
});

  $('dpListaBtn').addEventListener('click', () => {
    const caixa = $('dpLista');
    $('artigoLista').hidden = true;
    caixa.hidden = !caixa.hidden;
    if (!caixa.hidden) renderizarListaDps();
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('.campo-com-lista')) {
      $('dpLista').hidden = true;
      $('artigoLista').hidden = true;
    }
  });

  function slugArquivo(texto) {
    return String(texto || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/g, '');
  }

  function nomeArquivo(type) {
    const nome = slugArquivo($('name').value) || 'sem-nome';
    const rg = $('rg').value.replace(/[^0-9X]/gi, '').toUpperCase();
    const data = $('date').value || 'sem-data';
    const partes = ['qualificacao', nome];

    if (rg) partes.push(rg);
    partes.push(data);

    return `${partes.join('-')}.${type}`;
  }

  function confirmarGeracao() {
    const pendencias = atualizarConferencia();

    if (!pendencias.length || confirmarDownload) {
      guardarDpUsado();
      guardarArtigoUsado();
      return true;
    }

    confirmarDownload = true;
    $('download').textContent = 'Baixar PNG mesmo assim';
    $('downloadJpg').textContent = 'Baixar JPG mesmo assim';
    $('share').textContent = 'Compartilhar mesmo assim';
    $('status').textContent =
      `Ficha incompleta: falta ${pendencias.join(', ')}. ` +
      'Toque novamente para gerar mesmo assim.';

    temporizadorDownload = setTimeout(cancelarConfirmacaoDownload, 10000);
    return false;
  }

  function download(type) {
    if (!confirmarGeracao()) return;

    cancelarConfirmacaoDownload();
    draw();

    const mime = type === 'jpg' ? 'image/jpeg' : 'image/png';
    const a = document.createElement('a');
    a.href = canvas.toDataURL(mime, .94);
    a.download = nomeArquivo(type);
    a.click();
    $('status').textContent = `Imagem ${type.toUpperCase()} gerada.`;
  }

  async function compartilhar() {
    if (!confirmarGeracao()) return;

    cancelarConfirmacaoDownload();
    draw();

    const mime = 'image/jpeg';
    const blob = await new Promise(resolve => canvas.toBlob(resolve, mime, .94));

    if (!blob) {
      $('status').textContent = 'Não foi possível gerar a imagem para compartilhar.';
      return;
    }

    const arquivo = new File([blob], nomeArquivo('jpg'), { type: mime });

    if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      try {
        await navigator.share({
          files: [arquivo],
          title: 'Ficha de qualificação'
        });
        $('status').textContent = 'Ficha compartilhada.';
      } catch (erro) {
        if (erro.name !== 'AbortError') {
          $('status').textContent = 'Não foi possível compartilhar. Use o botão Baixar JPG.';
        }
      }
      return;
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo('jpg');
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('status').textContent =
      'Compartilhamento não disponível neste navegador. A ficha JPG foi baixada.';
  }

  $('download').addEventListener('click', () => download('png'));
  $('downloadJpg').addEventListener('click', () => download('jpg'));
  async function compartilharTodas() {
  if (!confirmarGeracao()) return;
  cancelarConfirmacaoDownload();
  fichas[fichaAtual] = capturarFicha();
  const volta = fichaAtual;
  const arquivos = [];
  for (let i = 0; i < fichas.length; i++) {
    aplicarFicha(i);
    await new Promise(r => setTimeout(r, 150));
    draw();
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', .94));
    if (blob) arquivos.push(new File([blob], nomeArquivo('jpg'), { type: 'image/jpeg' }));
  }
  aplicarFicha(volta);
  if (navigator.canShare && navigator.canShare({ files: arquivos })) {
    try { await navigator.share({ files: arquivos, title: 'Qualificações' }); $('status').textContent = arquivos.length + ' ficha(s) compartilhada(s).'; return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  arquivos.forEach(arq => { const a = document.createElement('a'); a.href = URL.createObjectURL(arq); a.download = arq.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
  $('status').textContent = arquivos.length + ' ficha(s) baixada(s).';
}

  $('share').addEventListener('click', compartilhar);
  $('shareTodas').addEventListener('click', compartilharTodas);
  $('clear').addEventListener('click', () => {
    if (!confirmarLimpeza) {
      confirmarLimpeza = true;
      $('clear').textContent = 'Confirmar limpeza';
      $('status').textContent = 'Toque novamente para apagar todos os dados e a fotografia.';
      setTimeout(() => {
        confirmarLimpeza = false;
        $('clear').textContent = 'Limpar';
      }, 4000);
      return;
    }

    confirmarLimpeza = false;
    cancelarConfirmacaoDownload();
    apagarRascunho();
    $('clear').textContent = 'Limpar';
    fields.forEach(id => $(id).value = '');
    preencherDataAtual();
    $('photo').value = '';
    $('cameraPhoto').value = '';
    photo = null;
    fotoRascunho = null;
    if (photoUrl) {
      URL.revokeObjectURL(photoUrl);
      photoUrl = null;
    }
    draw();
    fichas = [capturarFicha()];
    fichaAtual = 0;
    renderizarAbas();
    $('status').textContent = 'Formulário limpo. Data atual preenchida.';
  });

  function importarDaFolha() {
  const marca = '#importar=';
  if (!location.hash.startsWith(marca)) return false;

  try {
    const codigo = location.hash.slice(marca.length)
      .replace(/-/g, '+').replace(/_/g, '/');
    const texto = decodeURIComponent(escape(atob(codigo)));
    const dados = JSON.parse(texto);
    if (!dados || !Array.isArray(dados.fichas) || !dados.fichas.length) return false;

    const novas = dados.fichas.map(item => ({
      dados: {
        name: item.name || '',
        rg: item.rg || '',
        nickname: item.nickname || '',
        address: item.address || '',
        occurrence: item.occurrence || '',
        article: item.article || '',
        dp: item.dp || '',
        bopm: item.bopm || '',
        bopc: item.bopc || '',
        date: item.date || ''
      },
      foto: null,
      ajuste: { zoom: 1, x: 0, y: 0, rot: 0 },
      fotoImg: null
    }));

    const chaveFicha = d => (String(d.name || '').trim().toUpperCase() + '|' + String(d.rg || '').replace(/\D/g, ''));
    const existentes = new Set(fichas.map(f => chaveFicha(f.dados)));
    const novasFiltradas = novas.filter(f => !existentes.has(chaveFicha(f.dados)));
    if (!novasFiltradas.length) {
      history.replaceState(null, '', location.pathname + location.search);
      $('status').textContent = 'Essas fichas já estavam no aparelho. Nada foi duplicado.';
      return true;
    }
    novas.length = 0;
    novas.push(...novasFiltradas);

    const atualVazia = fichas.length === 1 &&
  !Object.entries(fichas[0].dados).some(([k, valor]) => k !== 'date' && String(valor || '').trim()) &&
  !fichas[0].foto;
    const primeira = atualVazia ? 0 : fichas.length;
    fichas = atualVazia ? novas : fichas.concat(novas);

    history.replaceState(null, '', location.pathname + location.search);
    aplicarFicha(primeira);
    $('status').textContent =
      novas.length === 1
        ? '1 ficha importada da Folha de Ocorrência. Falta a fotografia.'
        : novas.length + ' fichas importadas da Folha de Ocorrência. Faltam as fotografias.';
    return true;
  } catch (erro) {
    return false;
  }
}

let promptInstalar = null;

window.addEventListener('beforeinstallprompt', evento => {
  evento.preventDefault();
  promptInstalar = evento;
  $('instalarBtn').hidden = false;
});

$('instalarBtn').addEventListener('click', async () => {
  if (!promptInstalar) return;
  promptInstalar.prompt();
  await promptInstalar.userChoice;
  promptInstalar = null;
  $('instalarBtn').hidden = true;
});

window.addEventListener('appinstalled', () => {
  $('instalarBtn').hidden = true;
});

preencherDataAtual();

window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#importar=')) importarDaFolha();
});

const restaurou = restaurarRascunho();
if (!importarDaFolha() && restaurou) {
$('status').textContent = 'Rascunho restaurado deste aparelho.';
}

  if (fichas.length === 1 && fichaAtual === 0) {
    fichas[0] = capturarFicha();
  }
  renderizarAbas();

  draw();
})();
