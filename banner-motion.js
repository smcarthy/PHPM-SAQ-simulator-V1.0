(() => {
  'use strict';

  const toggle = document.querySelector('.banner-toggle');
  if (!toggle) return;
  const { sin, cos, PI } = Math;

  // Animate the illustration itself so the trees, skyline and shoreline occlude
  // the moving elements in the same order as the static artwork.
  function shoreScene(svg) {
    const clouds = svg.querySelectorAll('#clouds path');
    const birds = svg.querySelectorAll('#gulls path');
    const waves = svg.querySelectorAll('#ripples path');
    const glints = svg.querySelector('#glints');
    const sun = svg.querySelector('#sunlight');
    const boat = svg.querySelector('#sailboat');
    if (!glints || !sun || !boat) return null;
    const formation = [[397, 61, .7, -8], [360, 43, .9, -5], [346, 66, .55, 7]];
    const move = (node, x, y) => node.setAttribute('transform', 'translate(' + x + ' ' + y + ')');

    return time => {
      if (time === 0) glints.setAttribute('opacity', '1');
      clouds.forEach((cloud, i) => {
        const phase = time * (.061 + i * .009) + i * .41;
        move(cloud, (i % 2 ? 35 : 46) * sin(phase), 2.5 * sin(phase * 1.7));
      });

      // Cross the sky once per circuit. The flock wraps beyond the right
      // edge and re-enters behind the pale gradient on the left.
      const drift = (time * 14 + 295) % 830 - 295;
      birds.forEach((bird, i) => {
        const [x, y, size, bank] = formation[i];
        const phase = time * (1.12 + .06 * i) + 2.1 * i;
        const altitude = 6 * sin(time * .39 + i * .3) + 2.4 * sin(phase);
        const glide = Math.max(0, sin(phase));
        const beat = glide * sin(phase * 8);
        const tip = 13 * beat;
        const elbow = 4 * beat;
        // Keep the body level as the wingtips move through a deeper arc.
        bird.setAttribute('d', 'M0 ' + tip + ' Q8 ' + elbow + ' 12 6 Q16 ' + (elbow - 2) +
          ' 27 ' + (tip - 2) + ' Q17 ' + (elbow + 1) + ' 13 10 H11 Q8 ' + (elbow + 3) + ' 0 ' + tip);
        bird.setAttribute('transform', 'translate(' + (x + drift + 3 * sin(phase * .5)) + ' ' +
          (y + altitude) + ') scale(' + size + ') rotate(' + (bank + 5 * cos(phase)) + ' 12 7)');
      });

      waves.forEach((wave, i) => {
        const phase = time * (.92 + .16 * i) + i * 2;
        move(wave, 7 * sin(phase), 1.2 * cos(phase));
        wave.setAttribute('opacity', .71 + .24 * sin(phase * 1.3));
      });
      for (let i = 0; i < glints.children.length; i++) {
        const highlight = glints.children[i];
        const phase = time * (1.4 + i * .25) + i * 2.4;
        move(highlight, 5 * sin(phase), cos(phase));
        highlight.setAttribute('opacity', (.36 + .28 * sin(phase)) * (i === 2 ? .42 : 1));
        highlight.setAttribute('stroke-dasharray', (13 + 5 * cos(phase)) + ' 8');
      }
      move(sun, 3 * sin(time * 1.45), .55 + .55 * cos(time * 1.45));
      move(boat, 520 + 1.2 * cos(time * .73), 265 + 1.05 * sin(time * 1.45));
    };
  }

  // Coordinates below refer to the 1774 × 887 painting. Only the area
  // containing the window, cup and chair needs a transparent drawing layer.
  function libraryScene(canvas, painting) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.translate(-730, 0);

    // Gothic arches and the lamp in front of the lower left pane.
    const glass = new Path2D(
      'M747 451V416Q803 404 747 359V99Q750 45 797 11Q851 46 852 99V451Z ' +
      'M867 451V98Q871 40 942 3Q1016 39 1016 98V451Z ' +
      'M1034 451V96Q1036 39 1116 1Q1198 36 1200 96V451Z ' +
      'M1215 451V103Q1219 49 1272 16Q1324 51 1325 103V451Z');
    const panes = new Path2D();
    for (const [left, right] of [[747, 935], [941, 1113], [1119, 1326]]) {
      for (const [top, bottom] of [[0, 149], [159, 292], [303, 449]]) {
        panes.rect(left, top, right - left, bottom - top);
      }
    }
    const flakes = Array.from({ length: 145 }, () => {
      const depth = Math.random() ** 2;
      return {
        x: 710 + Math.random() * 660, y: Math.random() * 472,
        speed: 20 + 40 * depth + Math.random() * 8, phase: Math.random() * 2 * PI,
        size: 1.05 + 2.35 * depth, opacity: .48 + .46 * depth
      };
    });

    function snow(time) {
      ctx.save();
      ctx.clip(glass);
      ctx.clip(panes);
      ctx.fillStyle = '#fffef8';
      for (const flake of flakes) {
        const breeze = time * .83 + flake.phase;
        const x = flake.x + 11 * sin(breeze) + 8 * sin(time * .54);
        const y = (flake.y + time * flake.speed + 2 * sin(breeze * 1.6)) % 472 - 9;
        ctx.globalAlpha = flake.opacity * (.9 + .1 * cos(breeze));
        ctx.beginPath();
        ctx.arc(x, y, flake.size, 0, 2 * PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // Each rising curl starts at the coffee, spreads and dissipates in the air.
    const vapour = ctx.createLinearGradient(0, 509, 0, 344);
    vapour.addColorStop(0, 'rgba(255,241,204,0)');
    vapour.addColorStop(.14, 'rgba(255,239,212,.84)');
    vapour.addColorStop(.53, 'rgba(255,245,225,.62)');
    vapour.addColorStop(1, 'rgba(255,249,236,0)');
    function steam(time) {
      ctx.save();
      ctx.strokeStyle = vapour;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        for (let h = 0; h <= 165; h += 3) {
          const age = h / 165;
          const phase = h / 12 - time * (1.95 + .17 * i) + i * 1.7;
          const drift = 18 * age * sin(phase * .51 + i) + (3 + age * 9) * sin(phase);
          ctx.lineTo(998 + 10 * i + drift, 508 - h);
        }
        const strength = .68 + .3 * sin(time * 1.57 + i * 2);
        for (const [width, opacity] of [[16, .1], [8, .2], [3, .32]]) {
          ctx.lineWidth = width;
          ctx.globalAlpha = strength * opacity;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Lift just the fur over the rib cage. Feather the edges into the
    // resting shoulder, keeping the face, paws, chair and tail stationary.
    const fur = document.createElement('canvas');
    fur.width = 160;
    fur.height = 92;
    const layer = fur.getContext('2d');
    layer.drawImage(painting, 1376, 508, 160, 92, 0, 0, 160, 92);
    layer.globalCompositeOperation = 'destination-in';
    layer.scale(1, .65);
    const edge = layer.createRadialGradient(81, 47, 9, 81, 47, 76);
    edge.addColorStop(0, '#000');
    edge.addColorStop(.44, '#000e');
    edge.addColorStop(1, '#0000');
    layer.fillStyle = edge;
    layer.fillRect(0, 0, 160, 142);

    return time => {
      ctx.clearRect(730, 0, canvas.width, canvas.height);
      snow(time);
      steam(time);
      // A slightly quicker inhale, followed by a longer settling breath.
      const phase = time * 2 * PI / 3.65 + .14 * sin(time * .76);
      const breath = (.5 - .5 * cos(phase + .33 * (1 - cos(phase)))) * (6.3 + .6 * sin(time));
      ctx.drawImage(fur, 1376 + .45 * breath, 508 - breath);
    };
  }

  function run(draw) {
    if (!draw) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let userPaused = false;
    let visible = false;
    let frame = 0;
    let elapsed = 0;
    let previous = null;
    const preference = 'phpm.banner.paused';
    try {
      userPaused = sessionStorage.getItem(preference) === 'true';
    } catch { /* Motion controls also work with storage blocked. */ }

    let paused = reduce.matches || userPaused;

    function tick(now) {
      if (previous === null || now - previous >= 32) {
        if (previous !== null) elapsed += Math.min(now - previous, 100) / 1000;
        previous = now;
        draw(elapsed);
      }
      frame = requestAnimationFrame(tick);
    }

    function update() {
      const label = paused ? 'Play banner animation' : 'Pause banner animation';
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
      toggle.classList.toggle('paused', paused);
      if (paused || !visible || document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
        previous = null;
      } else if (!frame) {
        frame = requestAnimationFrame(tick);
      }
    }

    toggle.addEventListener('click', () => {
      userPaused = !paused;
      paused = userPaused;
      try { sessionStorage.setItem(preference, String(paused)); } catch { /* Page only. */ }
      update();
    });
    reduce.addEventListener('change', () => {
      paused = reduce.matches || userPaused;
      update();
    });
    document.addEventListener('visibilitychange', update);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(toggle.closest('section'));
    update();
    toggle.hidden = false;
  }

  const painting = document.querySelector('.library-scene img');
  if (painting) {
    const canvas = document.querySelector('.library-scene canvas');
    const start = () => {
      if (!painting.naturalWidth) return;
      canvas.hidden = false;
      run(libraryScene(canvas, painting));
    };
    if (painting.complete) start();
    else painting.addEventListener('load', start, { once: true });
  } else {
    const coast = document.querySelector('.shore-art');
    if (!coast) return;
    const start = () => {
      const svg = coast.contentDocument?.documentElement;
      if (svg?.localName === 'svg') run(shoreScene(svg));
    };
    if (coast.contentDocument?.documentElement?.localName === 'svg') start();
    else coast.addEventListener('load', start, { once: true });
  }
})();
