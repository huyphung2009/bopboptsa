import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';

const OUT_DIR = path.join(process.cwd(), 'public', 'exam-images', 'tsa-2027-shiba-02');
fs.mkdirSync(OUT_DIR, { recursive: true });

function saveCanvas(name, width, height, drawFn) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  drawFn(ctx, width, height);
  const outPath = path.join(OUT_DIR, name);
  fs.writeFileSync(outPath, canvas.toBuffer('image/png'));
  return `/exam-images/tsa-2027-shiba-02/${name}`;
}

function drawArrow(ctx, x1, y1, x2, y2, color = '#b91c1c', lw = 2.5) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = 10;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function renderAllShiba02Figures() {
  const urls = {};

  // 1. Math Q12: Bảng biến thiên y = f(x)
  urls.math_q12 = saveCanvas('math-q12-bbt.png', 720, 280, (ctx) => {
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    // Horizontal lines
    ctx.beginPath();
    ctx.moveTo(40, 75); ctx.lineTo(680, 75);
    ctx.moveTo(40, 125); ctx.lineTo(680, 125);
    // Vertical separator after x/y'/y
    ctx.moveTo(110, 30); ctx.lineTo(110, 250);
    // Double vertical line at x = 2
    ctx.moveTo(465, 75); ctx.lineTo(465, 250);
    ctx.moveTo(473, 75); ctx.lineTo(473, 250);
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('x', 75, 60);
    ctx.fillText("y'", 75, 108);
    ctx.fillText('y', 75, 195);

    ctx.font = '21px Georgia, serif';
    ctx.fillText('−∞', 155, 60);
    ctx.fillText('0', 290, 60);
    ctx.fillText('2', 469, 60);
    ctx.fillText('+∞', 630, 60);

    // y' row
    ctx.fillText('+', 222, 108);
    ctx.fillText('0', 290, 108);
    ctx.fillText('−', 378, 108);
    ctx.fillText('+', 550, 108);

    // y row values
    ctx.fillText('0', 155, 228);
    ctx.fillText('3', 290, 160);
    ctx.fillText('−3', 428, 228);
    ctx.fillText('−3', 506, 228);
    ctx.fillText('10', 630, 160);

    drawArrow(ctx, 175, 218, 272, 166, '#b91c1c', 2.5);
    drawArrow(ctx, 308, 166, 404, 218, '#b91c1c', 2.5);
    drawArrow(ctx, 526, 218, 610, 166, '#b91c1c', 2.5);
  });

  // 2. Math Q34: Tấm tôn hình vuông cạnh a
  urls.math_q34 = saveCanvas('math-q34-tam-ton.png', 820, 320, (ctx) => {
    // Left square
    const sx = 60, sy = 40, s = 230;
    ctx.fillStyle = '#fef2f2';
    ctx.fillRect(sx, sy, s, s);
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx, sy, s, s);

    // Inner rotated square (diamond-ish) & 4 triangles
    const cx = sx + s / 2, cy = sy + s / 2;
    const d = 62;
    const p1 = [cx - d, cy - d], p2 = [cx + d, cy - d], p3 = [cx + d, cy + d], p4 = [cx - d, cy + d];
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(...p1); ctx.lineTo(...p2); ctx.lineTo(...p3); ctx.lineTo(...p4); ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4 triangles to midpoints of sides
    const tips = [[cx, sy], [sx + s, cy], [cx, sy + s], [sx, cy]];
    const bases = [[p1, p2], [p2, p3], [p3, p4], [p4, p1]];
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(...bases[i][0]);
      ctx.lineTo(...tips[i]);
      ctx.lineTo(...bases[i][1]);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.stroke();
    }
    // Diagonals inside inner square
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, sy); ctx.lineTo(cx, sy + s);
    ctx.moveTo(sx, cy); ctx.lineTo(sx + s, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#111827';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillText('a', sx - 25, cy + 6);

    drawArrow(ctx, 325, cy, 435, cy, '#b91c1c', 4);

    // Right unfolded star
    const rx = 590, ry = cy;
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 2;
    const rp1 = [rx - d, ry - d], rp2 = [rx + d, ry - d], rp3 = [rx + d, ry + d], rp4 = [rx - d, ry + d];
    ctx.strokeRect(rx - d, ry - d, 2 * d, 2 * d);
    const rtips = [[rx, ry - s / 2], [rx + s / 2, ry], [rx, ry + s / 2], [rx - s / 2, ry]];
    const rbases = [[rp1, rp2], [rp2, rp3], [rp3, rp4], [rp4, rp1]];
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(...rbases[i][0]);
      ctx.lineTo(...rtips[i]);
      ctx.lineTo(...rbases[i][1]);
      ctx.closePath();
      ctx.stroke();
    }
  });

  // 3. Math Q37: Lưới ô vuông 5x5 + phần tô đậm + đường thẳng d
  urls.math_q37 = saveCanvas('math-q37-grid.png', 420, 420, (ctx) => {
    const ox = 70, oy = 70, cell = 56, n = 5;
    // Shaded region: column 1 (2nd col from left), rows 0, 1, 2 (top 3 squares)
    ctx.fillStyle = '#f8a5b0';
    ctx.fillRect(ox + cell * 1, oy + cell * 0, cell, cell * 3);

    // Grid lines
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath();
      ctx.moveTo(ox + i * cell, oy);
      ctx.lineTo(ox + i * cell, oy + n * cell);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ox, oy + i * cell);
      ctx.lineTo(ox + n * cell, oy + i * cell);
      ctx.stroke();
    }

    // Diagonal line d from bottom-left to top-right
    drawArrow(ctx, ox - 20, oy + n * cell + 20, ox + n * cell + 30, oy - 30, '#991b1b', 2.5);
    ctx.fillStyle = '#111827';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillText('d', ox + n * cell + 36, oy - 22);
  });

  // 4. Math Q40: Đồ thị hàm số y = mx^4 - (2m+1)x^2 + 2
  urls.math_q40 = saveCanvas('math-q40-graph.png', 640, 380, (ctx) => {
    const cx = 310, cy = 220;
    // Axes
    drawArrow(ctx, 50, cy, 590, cy, '#991b1b', 2);
    drawArrow(ctx, cx, 350, cx, 35, '#991b1b', 2);

    // W-shaped quartic curve: y = 0.00018 (x - cx)^4 - 0.032 (x - cx)^2 + (cy - 130)
    // Let's plot mathematically so A is at (cx, 90), B, C, D, E on y=cy
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    let started = false;
    for (let px = -220; px <= 220; px += 2) {
      const u = px / 100; // -2.2 .. 2.2
      // f(u) = 0.65 * u^4 - 2.6 * u^2 + 1.5
      const val = 0.65 * Math.pow(u, 4) - 2.6 * Math.pow(u, 2) + 1.5;
      const sx = cx + px;
      const sy = cy - val * 85;
      if (sy < 20 || sy > 360) continue;
      if (!started) {
        ctx.moveTo(sx, sy);
        started = true;
      } else {
        ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();

    // Roots of 0.65 u^4 - 2.6 u^2 + 1.5 = 0 => u^2 = (2.6 +- sqrt(2.6^2 - 3.9))/1.3 = (2.6 +- 1.691)/1.3
    // u_inner ~ +-0.836 => px ~ +-84; u_outer ~ +-1.817 => px ~ +-182
    const xB = cx - 182, xC = cx - 84, xD = cx + 84, xE = cx + 182, yA = cy - 1.5 * 85;

    // Triangle ACE lines (A-C and A-E)
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xC, cy);
    ctx.lineTo(cx, yA);
    ctx.lineTo(xE, cy);
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.fillText('A', cx - 20, yA - 8);
    ctx.fillText('B', xB - 14, cy + 24);
    ctx.fillText('C', xC + 6, cy + 24);
    ctx.fillText('O', cx - 18, cy + 24);
    ctx.fillText('D', xD - 18, cy + 24);
    ctx.fillText('E', xE + 8, cy + 24);
  });

  // 5. Science P1 Fig 1: Công thức cấu tạo catechin
  urls.sci_p1_fig1 = saveCanvas('sci-p1-catechin.png', 620, 320, (ctx) => {
    ctx.strokeStyle = '#991b1c';
    ctx.lineWidth = 2.4;
    ctx.fillStyle = '#7f1d1d';
    ctx.font = 'bold 20px Arial, sans-serif';

    const drawHex = (hx, hy, r, aromatic = false) => {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        pts.push([hx + r * Math.cos(a), hy + r * Math.sin(a)]);
      }
      ctx.beginPath();
      ctx.moveTo(...pts[0]);
      for (let i = 1; i < 6; i++) ctx.lineTo(...pts[i]);
      ctx.closePath();
      ctx.stroke();
      if (aromatic) {
        ctx.beginPath();
        ctx.arc(hx, hy, r * 0.58, 0, Math.PI * 2);
        ctx.stroke();
      }
      return pts;
    };

    const r = 48;
    const dx = r * Math.sqrt(3);
    // Ring A (left)
    const pA = drawHex(160, 155, r, true);
    // Ring C (middle, has O at top)
    const pC = drawHex(160 + dx, 155, r, false);
    // Ring B (right, attached to C2 of Ring C)
    const pB = drawHex(160 + dx * 2 + 22, 110, r, true);

    // Connect Ring C to Ring B
    ctx.beginPath();
    ctx.moveTo(...pC[0]);
    ctx.lineTo(...pB[3]);
    ctx.stroke();

    // Labels
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pC[5][0] - 12, pC[5][1] - 14, 24, 24);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillText('O', pC[5][0] - 8, pC[5][1] + 6);

    // Substituents
    // HO on left of Ring A
    ctx.beginPath(); ctx.moveTo(...pA[3]); ctx.lineTo(pA[3][0] - 32, pA[3][1] - 18); ctx.stroke();
    ctx.fillText('HO', pA[3][0] - 66, pA[3][1] - 16);
    // OH bottom of Ring A
    ctx.beginPath(); ctx.moveTo(...pA[1]); ctx.lineTo(pA[1][0], pA[1][1] + 34); ctx.stroke();
    ctx.fillText('OH', pA[1][0] - 14, pA[1][1] + 56);
    // OH bottom-right of Ring C
    ctx.beginPath(); ctx.moveTo(...pC[1]); ctx.lineTo(pC[1][0] + 28, pC[1][1] + 22); ctx.stroke();
    ctx.fillText('OH', pC[1][0] + 30, pC[1][1] + 32);
    // Two OH on Ring B
    ctx.beginPath(); ctx.moveTo(...pB[5]); ctx.lineTo(pB[5][0] + 34, pB[5][1] - 18); ctx.stroke();
    ctx.fillText('OH', pB[5][0] + 38, pB[5][1] - 14);
    ctx.beginPath(); ctx.moveTo(...pB[0]); ctx.lineTo(pB[0][0] + 34, pB[0][1] + 18); ctx.stroke();
    ctx.fillText('OH', pB[0][0] + 38, pB[0][1] + 24);
  });

  // 6. Science P1 Fig 2: Thu hoạch lá trà
  urls.sci_p1_fig2 = saveCanvas('sci-p1-tea-leaves.png', 520, 320, (ctx) => {
    // Stem
    ctx.strokeStyle = '#4d7c0f';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(260, 290);
    ctx.lineTo(260, 120);
    ctx.stroke();

    // Red cut line (1 chồi + 2 lá non)
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(240, 215);
    ctx.lineTo(280, 215);
    ctx.stroke();

    const drawLeaf = (x1, y1, x2, y2, w) => {
      ctx.save();
      ctx.fillStyle = '#84cc16';
      ctx.strokeStyle = '#4d7c0f';
      ctx.lineWidth = 2;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const len = Math.hypot(x2 - x1, y2 - y1);
      ctx.translate(x1, y1);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.5, -w, len, 0);
      ctx.quadraticCurveTo(len * 0.5, w, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      void mx; void my;
    };

    drawLeaf(260, 140, 210, 60, 18); // Lá 3 (chồi)
    drawLeaf(260, 175, 165, 105, 22); // Lá 2
    drawLeaf(260, 200, 355, 115, 24); // Lá 4
    drawLeaf(260, 245, 150, 175, 28); // Lá 1
    drawLeaf(260, 260, 385, 200, 30); // Lá 5

    const drawTag = (tx, ty, text) => {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 1.5;
      ctx.fillRect(tx, ty, 52, 32);
      ctx.strokeRect(tx, ty, 52, 32);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 16px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(text, tx + 26, ty + 22);
    };

    drawTag(115, 190, 'Lá 1');
    drawTag(125, 45, 'Lá 2');
    drawTag(218, 18, 'Lá 3');
    drawTag(355, 50, 'Lá 4');
    drawTag(365, 125, 'Lá 5');
  });

  // 7. Science P3: Thí nghiệm di chuyển các chất qua màng (3 cốc)
  urls.sci_p3_beakers = saveCanvas('sci-p3-beakers.png', 760, 320, (ctx) => {
    const labels = [
      { x: 140, cup: 'Cốc 1', egg: 'A', conc: 'Nước cất' },
      { x: 380, cup: 'Cốc 2', egg: 'B', conc: 'Muối 10%' },
      { x: 620, cup: 'Cốc 3', egg: 'C', conc: 'Muối 20%' },
    ];
    for (const item of labels) {
      const cx = item.x;
      // Beaker
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 2.5;
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(cx - 50, 165, 100, 78);
      ctx.beginPath();
      ctx.moveTo(cx - 58, 110);
      ctx.lineTo(cx - 50, 125);
      ctx.lineTo(cx - 50, 243);
      ctx.lineTo(cx + 50, 243);
      ctx.lineTo(cx + 50, 110);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, 110, 50, 10, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Egg above beaker
      ctx.fillStyle = '#f9fafb';
      ctx.beginPath();
      ctx.ellipse(cx + 55, 65, 22, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Arrow into beaker
      drawArrow(ctx, cx + 30, 70, cx, 130, '#111827', 2);

      // Labels
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.egg, cx + 55, 26);
      ctx.fillText(item.cup, cx, 280);
      ctx.font = '14px Arial, sans-serif';
      ctx.fillStyle = '#4b5563';
      ctx.fillText(item.conc, cx, 302);
    }
  });

  // 8. Science P6: Hiệu ứng cổ chai
  urls.sci_p6_bottleneck = saveCanvas('sci-p6-bottleneck.png', 760, 320, (ctx) => {
    // Bottle 1 (standing)
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(80, 120, 110, 170);
    ctx.strokeRect(118, 70, 34, 50);

    // Dots inside bottle 1
    const dots1 = [
      [100, 260, '#111827'], [125, 270, '#ffffff'], [155, 265, '#9ca3af'],
      [110, 230, '#ffffff'], [140, 235, '#111827'], [165, 225, '#9ca3af'],
      [100, 195, '#111827'], [130, 200, '#9ca3af'], [160, 190, '#ffffff'],
      [115, 160, '#ffffff'], [145, 155, '#111827'], [135, 135, '#9ca3af'],
    ];
    for (const [dx, dy, col] of dots1) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(dx, dy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    drawArrow(ctx, 215, 230, 295, 230, '#111827', 2.5);

    // Tilted bottle pouring into small cup
    ctx.save();
    ctx.translate(395, 125);
    ctx.rotate(2.2);
    ctx.strokeRect(-45, -75, 90, 130);
    ctx.strokeRect(-16, -110, 32, 35);
    ctx.restore();

    // Small cup 1
    ctx.strokeRect(355, 225, 70, 65);
    for (const [dx, dy, col] of [[390, 210, '#111827'], [380, 270, '#111827'], [405, 268, '#9ca3af']]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(dx, dy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    drawArrow(ctx, 455, 230, 540, 230, '#111827', 2.5);

    // Final cup
    ctx.strokeRect(575, 225, 75, 65);
    for (const [dx, dy, col] of [[595, 272, '#111827'], [622, 272, '#9ca3af'], [608, 254, '#111827']]) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(dx, dy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  });

  // 9. Science P7 Fig 1: Glucose (alpha, mạch hở, beta)
  urls.sci_p7_glucose = saveCanvas('sci-p7-glucose.png', 780, 280, (ctx) => {
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#7f1d1d';
    ctx.font = '16px Arial, sans-serif';
    ctx.textAlign = 'center';

    const drawPyranose = (cx, cy, label, beta = false) => {
      const pts = [
        [cx - 50, cy],
        [cx - 25, cy - 35],
        [cx + 25, cy - 35],
        [cx + 50, cy],
        [cx + 25, cy + 35],
        [cx - 25, cy + 35],
      ];
      ctx.beginPath();
      ctx.moveTo(...pts[0]);
      for (let i = 1; i < 6; i++) ctx.lineTo(...pts[i]);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pts[2][0] - 10, pts[2][1] - 10, 20, 20);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillText('O', pts[2][0], pts[2][1] + 6);
      ctx.fillText('OH', pts[1][0], pts[1][1] - 24);
      ctx.beginPath(); ctx.moveTo(...pts[1]); ctx.lineTo(pts[1][0], pts[1][1] - 20); ctx.stroke();
      ctx.fillText('OH', pts[3][0] + 18, beta ? pts[3][1] - 16 : pts[3][1] + 24);
      ctx.fillText('OH', pts[4][0], pts[4][1] + 24);
      ctx.fillText('OH', pts[5][0], pts[5][1] + 24);
      ctx.fillText(label, cx, cy + 95);
    };

    drawPyranose(140, 130, 'α-glucose', false);
    drawArrow(ctx, 225, 130, 290, 130, '#b91c1c', 2);
    drawArrow(ctx, 290, 142, 225, 142, '#b91c1c', 2);

    // Open chain in middle
    ctx.strokeStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(390, 45);
    ctx.lineTo(390, 210);
    ctx.stroke();
    ctx.fillStyle = '#7f1d1d';
    ctx.fillText('CHO (1)', 390, 35);
    ctx.fillText('H — C — OH', 390, 75);
    ctx.fillText('HO — C — H', 390, 108);
    ctx.fillText('H — C — OH', 390, 141);
    ctx.fillText('H — C — OH', 390, 174);
    ctx.fillText('CH₂OH (6)', 390, 225);
    ctx.fillText('glucose, mạch hở', 390, 255);

    drawArrow(ctx, 480, 130, 545, 130, '#b91c1c', 2);
    drawArrow(ctx, 545, 142, 480, 142, '#b91c1c', 2);
    drawPyranose(640, 130, 'β-glucose', true);
  });

  // 10. Science P8 Fig 1: Bình Moka cấu tạo & nguyên lý hoạt động
  urls.sci_p8_moka = saveCanvas('sci-p8-moka.png', 760, 340, (ctx) => {
    // Left schematic
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 2;
    // Upper chamber
    ctx.strokeRect(180, 50, 120, 100);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(184, 100, 112, 48);
    // Coffee filter
    ctx.fillStyle = '#92400e';
    ctx.fillRect(184, 152, 112, 24);
    // Lower chamber
    ctx.strokeRect(170, 180, 140, 110);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(174, 225, 132, 62);
    // Funnel tube
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(235, 100, 10, 160);

    ctx.fillStyle = '#111827';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Ngăn chứa cà phê', 160, 105);
    ctx.fillText('Van an toàn', 160, 235);
    ctx.textAlign = 'left';
    ctx.fillText('Ngăn chứa cà phê bột', 320, 165);
    ctx.fillText('Ngăn chứa nước', 320, 245);

    // Right operating principle box
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(460, 40, 240, 260);
    ctx.strokeRect(460, 40, 240, 260);
    ctx.fillStyle = '#78350f';
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillText('NGUYÊN LÝ HOẠT ĐỘNG', 580, 68);
    ctx.font = '14px Arial, sans-serif';
    ctx.fillText('Dòng chảy cà phê ↑', 580, 120);
    ctx.fillText('Bột cà phê', 580, 165);
    ctx.fillText('Hơi nước + Áp suất ↑', 580, 215);
    ctx.fillText('Nước sôi + Nguồn nhiệt', 580, 265);
  });

  // 11. Science P8 Fig 2 & 3: Đồ thị lượng nước dịch chuyển & đồ thị T-Q
  urls.sci_p8_graphs = saveCanvas('sci-p8-graphs.png', 760, 320, (ctx) => {
    // Left graph: Hình 2
    const gx = 75, gy = 250, gw = 270, gh = 200;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, gy - gh); ctx.lineTo(gx, gy); ctx.lineTo(gx + gw, gy);
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.font = '12px Arial, sans-serif';
    ctx.textAlign = 'center';
    for (const [t, lbl] of [[0, '20'], [0.25, '40'], [0.5, '60'], [0.75, '80'], [1, '100']]) {
      ctx.fillText(lbl, gx + t * gw, gy + 18);
    }
    ctx.textAlign = 'right';
    for (let v = 0; v <= 140; v += 20) {
      ctx.fillText(String(v), gx - 8, gy - (v / 140) * gh + 4);
    }

    // 3 curves: 30ml (red dotted), 100ml (blue dashed), 225ml (green dashed)
    const drawCurve = (color, dash, fn) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (let t = 20; t <= 98; t += 2) {
        const val = fn(t);
        if (val > 140) continue;
        const px = gx + ((t - 20) / 80) * gw;
        const py = gy - (val / 140) * gh;
        if (t === 20) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };
    // 100ml curve passes ~48ml at 67°C and ~90ml at ~75°C
    drawCurve('#dc2626', [3, 4], (t) => 1.8 * Math.exp(0.044 * (t - 20)) - 1.8);
    drawCurve('#1d4ed8', [8, 5], (t) => 6.0 * Math.exp(0.047 * (t - 20)) - 6.0);
    drawCurve('#15803d', [8, 5], (t) => 12.0 * Math.exp(0.046 * (t - 20)) - 12.0);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#dc2626'; ctx.fillText('⋯ 30ml', gx + 20, gy - gh + 20);
    ctx.fillStyle = '#1d4ed8'; ctx.fillText('-- 100ml', gx + 20, gy - gh + 38);
    ctx.fillStyle = '#15803d'; ctx.fillText('-- 225ml', gx + 20, gy - gh + 56);
    ctx.fillStyle = '#111827';
    ctx.font = 'italic 13px Arial, sans-serif';
    ctx.fillText('Hình 2. Lượng nước dịch chuyển theo T', gx, gy + 45);

    // Right graph: Hình 3 (Heating curve A-B, C-D)
    const hx = 440, hy = 250, hw = 240, hh = 190;
    drawArrow(ctx, hx, hy, hx, hy - hh, '#b91c1c', 2);
    drawArrow(ctx, hx, hy, hx + hw, hy, '#b91c1c', 2);
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + 35, hy - 48); // A
    ctx.lineTo(hx + 80, hy - 48); // B
    ctx.lineTo(hx + 125, hy - 118); // C
    ctx.lineTo(hx + 175, hy - 118); // D
    ctx.lineTo(hx + 210, hy - 165);
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText('A', hx + 30, hy - 56);
    ctx.fillText('B', hx + 80, hy - 32);
    ctx.fillText('C', hx + 120, hy - 126);
    ctx.fillText('D', hx + 175, hy - 102);
    ctx.font = 'italic 13px Arial, sans-serif';
    ctx.fillText('Nhiệt độ (K)', hx - 10, hy - hh - 10);
    ctx.fillText('Năng lượng (J)', hx + hw - 70, hy + 22);
    ctx.fillText('Hình 3. Đồ thị T - Năng lượng', hx, hy + 45);
  });

  return urls;
}
