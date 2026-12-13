(() => {
  'use strict';

  const toggle = document.querySelector('.banner-toggle');
  if (!toggle) return;
  const { sin, cos, PI } = Math;

  // The same breeze lifts the fly of the flag and bends the treetops.
  function waterfrontWind(svg) {
    const cloth = svg.querySelector('#flag-cloth');
    const field = svg.querySelector('#flag-field');
    const leaf = svg.querySelector('#flag-leaf');
    if (!cloth || !field || !leaf) return () => {};
    const trees = Array.from(svg.querySelectorAll('use[href="#pine"]'), tree => ({
      tree, rest: tree.getAttribute('transform')
    }));

    return time => {
      const breeze = .58 + .25 * sin(time * 1.08) + .17 * sin(time * 1.81);
      trees.forEach(({ tree, rest }, i) => {
        // Local pine coordinates run from the tip at y=0 to the roots at 102.
        const gust = .011 * breeze + .009 * sin(time * 1.08 - i * .53) +
          .003 * sin(time * 2.36 + i * 1.7);
        tree.setAttribute('transform', `${rest} matrix(1 0 ${-gust} 1 ${102 * gust} 0)`);
      });

      // A travelling fold, anchored along the pole. The red and white
      // sections share the same cloth edge so no gaps can open between them.
      const phase = time * 3.25 + .6 * sin(time * .93);
      const wave = x => (x / 24) * ((1.3 + breeze) * sin(phase - x * .27) +
        .48 * sin(phase * 1.72 - x * .48));
      const width = 1 - .028 * sin(phase - .5);
      function strip(start, end) {
        const point = x => `${634.5 + width * x} ${92 + wave(x)}`;
        let path = 'M' + point(start);
        for (let x = start; x < end; x += 3) path += ' L' + point(x + 3);
        path += ' v12';
        for (let x = end - 3; x >= start; x -= 3) path += ` L${634.5 + width * x} ${104 + wave(x)}`;
        return path + 'Z';
      }
      cloth.setAttribute('d', strip(0, 24));
      field.setAttribute('d', strip(6, 18));
      const tilt = (wave(14) - wave(10)) * 11;
      leaf.setAttribute('transform', `translate(${634.5 + width * 12} ${98 + wave(12)}) rotate(${tilt})`);
    };
  }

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
    const wind = waterfrontWind(svg);
    const formation = [[397, 61, .7, -8], [360, 43, .9, -5], [346, 66, .55, 7]];
    const move = (node, x, y) => node.setAttribute('transform', 'translate(' + x + ' ' + y + ')');

    return time => {
      wind(time);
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

  // Local coordinates start at (1330, 490) in the painting. The cat's head
  // pivots above a tucked chest, with the tail still curled in front.
  function curiousCat(ctx, painting) {
    const head = new Path2D(
      'M26 72Q32 74 42 75Q52 65 68 65L65 64Q75 62 81 64Q87 56 91 54Q94 58 94 79' +
      'Q105 86 102 99L104 98L101 103L104 102Q101 108 94 111L95 112' +
      'Q89 119 78 122Q68 124 57 122L46 120Q32 116 31 106L29 105L31 104' +
      'L29 100L31 101L30 95L32 96L28 87L30 88Z');
    const chest = new Path2D(
      'M42 75L78 57L94 47Q108 74 113 114Q98 113 90 119Q80 125 55 122L33 124' +
      'Q37 119 35 113L37 114Q32 95 42 75Z');
    const chair = new Path2D('M24 70L46 75L50 119L33 124L31 129L18 130L18 108L28 108Z');
    const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

    // The eyelids open before the chin lifts. The irises track the window.
    function eye(x, y, angle, open, gaze) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-7.8, 0);
      ctx.quadraticCurveTo(0, -1 - 9 * open, 7.8, 0);
      ctx.quadraticCurveTo(0, -1 + 10 * open, -7.8, 0);
      ctx.closePath();
      const iris = ctx.createLinearGradient(0, -5, 0, 5);
      iris.addColorStop(0, '#4e471b');
      iris.addColorStop(.72, '#c1b555');
      iris.addColorStop(1, '#f1cb6d');
      ctx.fillStyle = iris;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#492413';
      ctx.stroke();
      ctx.clip();
      ctx.translate(-1.7 * gaze, -1.45 * gaze);
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.8, 5.4, 0, 0, PI * 2);
      ctx.fillStyle = '#221a11';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-1.5, -1.5, 1.25, 0, PI * 2);
      ctx.fillStyle = '#fff8d5';
      ctx.fill();
      ctx.restore();
    }

    return time => {
      // First glance after seven visible seconds, then one per minute.
      const firstGlance = 7;
      const t = (time + 60 - firstGlance) % 60;
      if (t > 5.4) return;
      const lift = ease((t - .35) / 1.1) * ease((5.4 - t) / 1.45);
      const gaze = ease((t - .8) / .95) * ease((4.65 - t) / .95);
      const blink = ease(Math.abs(t - 3.14) / .19);
      const open = ease(t / .5) * ease((4.85 - t) / .8) * blink;
      ctx.save();
      ctx.translate(1330, 490);

      if (lift > 0) {
        // Reveal matching upholstery and striped shoulder fur under the jaw.
        ctx.save();
        ctx.globalAlpha = ease(lift * 7);
        ctx.clip(chair);
        ctx.drawImage(painting, 1332, 560, 19, 60, 18, 70, 35, 60);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = ease(lift * 7);
        ctx.clip(chest);
        ctx.drawImage(painting, 1431, 533, 61, 36, 30, 46, 85, 79);
        const shadow = ctx.createRadialGradient(64, 78, 8, 73, 85, 46);
        shadow.addColorStop(0, '#341709ee');
        shadow.addColorStop(.5, '#531c06b0');
        shadow.addColorStop(1, '#4e140500');
        ctx.fillStyle = shadow;
        ctx.fillRect(32, 47, 82, 78);
        ctx.restore();
      }

      ctx.translate(68 - 5.5 * lift, 98 - 30 * lift - 2 * gaze);
      ctx.rotate(.32 * lift - .095 * gaze);
      ctx.translate(-68, -98);
      if (lift > 0) {
        ctx.save();
        ctx.globalAlpha = ease(lift * 4);
        const chin = ctx.createLinearGradient(75, 120, 77, 129);
        chin.addColorStop(0, '#ffebc7');
        chin.addColorStop(.38, '#f8d69a');
        chin.addColorStop(1, '#9c5124');
        ctx.fillStyle = chin;
        ctx.fill(new Path2D('M50 115Q61 129 73 128L72 127Q85 127 94 110Z'));
        ctx.restore();
        ctx.save();
        ctx.clip(head);
        ctx.drawImage(painting, 1355, 542, 80, 74, 25, 52, 80, 74);
        ctx.restore();
        ctx.globalAlpha = ease(lift * 7);
        ctx.strokeStyle = 'rgba(255,237,190,.62)';
        ctx.lineWidth = .55;
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.moveTo(74 + 13 * side, 117 + i);
            ctx.quadraticCurveTo(74 + 37 * side, 112 - 5 * side + i * 3,
              74 + 52 * side, 108 - 9 * side + i * 6);
            ctx.stroke();
          }
        }
      }
      if (open > 0) {
        eye(58, 107.5, .21, open, gaze);
        eye(86, 100, -.59, open, gaze);
      }
      ctx.restore();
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

    const glance = curiousCat(ctx, painting);

    // Lift just the fur over the rib cage. Feather the edges into the
    // resting shoulder, independently of the glance towards the window.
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
      glance(time);
    };
  }

  function deskScene(svg) {
    const hand = svg.querySelector('#second-hand');
    const clouds = svg.querySelector('#morning-clouds');
    const birds = svg.querySelector('#swifts');
    const wisps = svg.querySelectorAll('#steam path');
    if (!hand || !clouds || !birds) return null;
    return time => {
      hand.setAttribute('transform', 'rotate(' + 6 * Math.floor(time) + ')');
      clouds.setAttribute('transform', 'translate(' + 37 * sin(time * .055) + ' 0)');
      birds.setAttribute('transform', `translate(${45 * sin(time * .14)} ${6 * sin(time * .76)})`);
      wisps.forEach((wisp, i) => {
        const rise = (time / 3.8 + i / 3) % 1;
        const curl = 16 * sin(2 * PI * rise + i);
        const height = 45 + 24 * rise;
        wisp.setAttribute('opacity', .9 * sin(PI * rise));
        wisp.setAttribute('d', `M${18 * (i - 1)} ${-12 - 24 * rise}c${curl} -24 ${-curl} -34 0 ${-height}`);
      });
    };
  }

  function stationScene(svg) {
    const routes = svg.querySelector('.routes');
    const points = svg.querySelector('.map-points');
    const dots = svg.querySelectorAll('.response circle');
    const lines = routes.querySelectorAll('path');
    const rings = points.querySelectorAll('circle');
    return time => {
      routes.setAttribute('opacity', '1');
      points.setAttribute('opacity', '1');
      // Stagger the traces so each part of the map has a quiet interval.
      lines.forEach((path, i) => {
        const phase = (time / 8 + i / lines.length) % 1;
        const travel = Math.min(1, phase * 2.5);
        path.setAttribute('stroke-dashoffset', -travel);
        path.setAttribute('opacity', sin(PI * travel));
        const ripple = Math.min(1, phase * 3);
        rings[i].setAttribute('r', 18 + 34 * ripple);
        rings[i].setAttribute('opacity', sin(PI * ripple) * .85);
      });
      dots.forEach((dot, i) => {
        const lift = Math.max(0, sin(time * 2.5 - i * .85));
        dot.setAttribute('cy', -11 * lift);
        dot.setAttribute('opacity', .58 + .42 * lift);
      });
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

  const stations = document.querySelector('.station-art svg');
  const painting = document.querySelector('.library-scene img');
  if (stations) {
    run(stationScene(stations));
    return;
  }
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
    const art = document.querySelector('.shore-art, .desk-art');
    if (!art) return;
    const scene = art.classList.contains('desk-art') ? deskScene : shoreScene;
    const start = () => {
      const svg = art.contentDocument?.documentElement;
      if (svg?.localName === 'svg') run(scene(svg));
    };
    if (art.contentDocument?.documentElement?.localName === 'svg') start();
    else art.addEventListener('load', start, { once: true });
  }
})();
