/* =========================================================
   极简纪念相册交互逻辑（纯原生 JS）
   ========================================================= */

(function () {
  const data = window.MEMORIAL_DATA;
  if (!data) return;

  let lightboxList = [];
  let lightboxIndex = 0;

  const el = {
    heroPortrait: document.getElementById("hero-portrait"),
    heroName: document.getElementById("hero-name"),
    heroDates: document.getElementById("hero-dates"),
    heroBio: document.getElementById("hero-bio"),
    treeCanvas: document.getElementById("tree-canvas"),
    footerText: document.getElementById("footer-text"),
    personModal: document.getElementById("person-modal"),
    personModalClose: document.getElementById("person-modal-close"),
    modalAvatar: document.getElementById("modal-person-avatar"),
    modalName: document.getElementById("modal-person-name"),
    modalSub: document.getElementById("modal-person-sub"),
    modalPhotosGrid: document.getElementById("modal-photos-grid"),
    lightbox: document.getElementById("lightbox"),
    lightboxClose: document.getElementById("lightbox-close"),
    lightboxPrev: document.getElementById("lightbox-prev"),
    lightboxNext: document.getElementById("lightbox-next"),
    lightboxImg: document.getElementById("lightbox-img"),
    lightboxCounter: document.getElementById("lightbox-counter")
  };

  function getPhotosByPerson(personId) {
    return data.photos.filter((p) => Array.isArray(p.people) && p.people.includes(personId));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function makeFallbackAvatar(label) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="#e6ddd0"/><text x="100" y="114" text-anchor="middle" font-family="serif" font-size="38" fill="#6b5d50">${escapeHtml(label)}</text></svg>`;
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  }

  function getAvatarSrc(person) {
    return person.avatar ? encodeURI(person.avatar) : makeFallbackAvatar(person.name);
  }

  function renderHeroAndFooter() {
    document.title = data.siteTitle;
    el.heroPortrait.src = data.honoree.portrait ? encodeURI(data.honoree.portrait) : makeFallbackAvatar(data.honoree.name);
    el.heroPortrait.alt = data.honoree.name;
    el.heroName.textContent = data.honoree.name;
    el.heroDates.textContent = data.honoree.dates;
    el.heroBio.textContent = data.honoree.bio;
    el.footerText.textContent = `${data.siteTitle} · ${data.honoree.dates}`;
  }

  function createPersonNode(personId, options) {
    const person = data.people[personId];
    if (!person) return document.createElement("div");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.personId = personId;
    btn.className =
      "person-node" +
      (person.isHonoree ? " is-honoree" : "") +
      (options && options.muted ? " is-muted" : "");
    btn.innerHTML = `
      <img class="person-node-avatar" src="${getAvatarSrc(person)}" alt="${escapeHtml(person.name)}" loading="lazy">
      <span class="person-node-name">${escapeHtml(person.name)}</span>
    `;
    btn.addEventListener("click", () => openPersonModal(personId));
    return btn;
  }

  function renderTreeItem(item) {
    if (item.gap) {
      const gap = document.createElement("div");
      gap.className = "tree-gap";
      gap.style.width = `${item.gap}px`;
      return gap;
    }
    if (item.subtree) {
      const sub = document.createElement("div");
      sub.className = "tree-subtree";

      const pRow = document.createElement("div");
      pRow.className = "tree-subrow";
      (item.subtree.parents || []).forEach((p) => {
        pRow.appendChild(renderTreeItem(p));
      });
      sub.appendChild(pRow);

      if (item.subtree.children && item.subtree.children.length) {
        const cRow = document.createElement("div");
        cRow.className = "tree-subrow";
        item.subtree.children.forEach((c) => {
          cRow.appendChild(renderTreeItem(c));
        });
        sub.appendChild(cRow);
      }
      return sub;
    }
    if (item.id) {
      return createPersonNode(item.id, item);
    }
    return document.createElement("div");
  }

  function renderFamilyTree() {
    el.treeCanvas.innerHTML = "";
    const tree = data.familyTree;
    if (!tree || !Array.isArray(tree.rows)) return;

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "tree-lines-svg");
    el.treeCanvas.appendChild(svg);

    tree.rows.forEach((rowItems) => {
      const row = document.createElement("div");
      row.className = "tree-row";

      rowItems.forEach((item) => {
        row.appendChild(renderTreeItem(item));
      });

      el.treeCanvas.appendChild(row);
    });

    requestAnimationFrame(drawTreeConnectors);
    window.addEventListener("resize", drawTreeConnectors);
  }

  function drawTreeConnectors() {
    const tree = data.familyTree;
    const svg = el.treeCanvas.querySelector(".tree-lines-svg");
    if (!tree || !svg) return;

    const canvasRect = el.treeCanvas.getBoundingClientRect();
    const width = el.treeCanvas.scrollWidth;
    const height = el.treeCanvas.scrollHeight;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.innerHTML = "";

    const svgNS = "http://www.w3.org/2000/svg";
    const nodeRect = (id) => {
      const node = el.treeCanvas.querySelector(`.person-node[data-person-id="${id}"]`);
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return {
        left: r.left - canvasRect.left,
        right: r.right - canvasRect.left,
        top: r.top - canvasRect.top,
        bottom: r.bottom - canvasRect.top,
        cx: r.left - canvasRect.left + r.width / 2,
        cy: r.top - canvasRect.top + r.height / 2
      };
    };

    const addLine = (x1, y1, x2, y2, dashed) => {
      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("x1", x1.toFixed(1));
      line.setAttribute("y1", y1.toFixed(1));
      line.setAttribute("x2", x2.toFixed(1));
      line.setAttribute("y2", y2.toFixed(1));
      line.setAttribute("stroke", dashed ? "#cbbba8" : "#c5b5a2");
      line.setAttribute("stroke-width", "1.6");
      line.setAttribute("stroke-linecap", "round");
      if (dashed) line.setAttribute("stroke-dasharray", "4 4");
      svg.appendChild(line);
    };

    // 0. 顶层同辈兄弟姐妹上方连线
    (tree.siblingLinks || []).forEach((group) => {
      const rects = group.map(nodeRect).filter(Boolean);
      if (rects.length < 2) return;
      const topY = Math.min(...rects.map((r) => r.top));
      const barY = Math.max(8, topY - 22);
      const minX = Math.min(...rects.map((r) => r.cx));
      const maxX = Math.max(...rects.map((r) => r.cx));
      addLine(minX, barY, maxX, barY, false);
      rects.forEach((r) => {
        addLine(r.cx, barY, r.cx, r.top, false);
      });
    });

    // 1. 夫妻横线
    (tree.couples || []).forEach((c) => {
      const a = nodeRect(c.a);
      const b = nodeRect(c.b);
      if (!a || !b) return;
      const leftNode = a.cx < b.cx ? a : b;
      const rightNode = a.cx < b.cx ? b : a;
      const y = (leftNode.cy + rightNode.cy) / 2;
      addLine(leftNode.right, y, rightNode.left, y, c.style === "dashed");
    });

    // 2. 父母到子女的正交连线
    (tree.parentLinks || []).forEach((link) => {
      const pRects = (link.parents || []).map(nodeRect).filter(Boolean);
      const cRects = (link.children || []).map(nodeRect).filter(Boolean);
      if (!pRects.length || !cRects.length) return;

      let anchorX;
      let anchorY;
      if (pRects.length >= 2) {
        const leftP = pRects[0].cx < pRects[1].cx ? pRects[0] : pRects[1];
        const rightP = pRects[0].cx < pRects[1].cx ? pRects[1] : pRects[0];
        anchorX = (leftP.right + rightP.left) / 2;
        anchorY = (leftP.cy + rightP.cy) / 2;
      } else {
        anchorX = pRects[0].cx;
        anchorY = pRects[0].bottom;
      }

      const parentBottom = Math.max(...pRects.map((r) => r.bottom));
      const childTop = Math.min(...cRects.map((r) => r.top));
      const busY = parentBottom + (childTop - parentBottom) * 0.5;

      // 从父母中点垂直到水平总线上
      addLine(anchorX, anchorY, anchorX, busY, false);

      // 水平总线覆盖所有子女中心点及父母锚点
      const xs = [anchorX, ...cRects.map((r) => r.cx)];
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      if (maxX - minX > 0.5) {
        addLine(minX, busY, maxX, busY, false);
      }

      // 水平总线垂直到每个子女顶部中心
      cRects.forEach((r) => {
        addLine(r.cx, busY, r.cx, r.top, false);
      });
    });
  }

  function openPersonModal(personId) {
    const person = data.people[personId];
    if (!person) return;

    const photos = getPhotosByPerson(personId);
    el.modalAvatar.src = getAvatarSrc(person);
    el.modalAvatar.alt = person.name;
    el.modalName.textContent = person.name;
    el.modalSub.textContent = `共 ${photos.length} 张`;

    el.modalPhotosGrid.innerHTML = "";
    if (photos.length === 0) {
      el.modalPhotosGrid.innerHTML = `<div class="empty-state">暂未收录照片</div>`;
    } else {
      photos.forEach((photo, idx) => {
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = "photo-tile";
        tile.innerHTML = `<img src="${encodeURI(photo.src)}" alt="${escapeHtml(person.name)}" loading="lazy">`;
        tile.addEventListener("click", () => openLightbox(photos, idx));
        el.modalPhotosGrid.appendChild(tile);
      });
    }

    el.personModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closePersonModal() {
    el.personModal.classList.add("hidden");
    if (el.lightbox.classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
  }

  function openLightbox(list, index) {
    lightboxList = list;
    lightboxIndex = index;
    updateLightbox();
    el.lightbox.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function updateLightbox() {
    const photo = lightboxList[lightboxIndex];
    if (!photo) return;
    el.lightboxImg.src = encodeURI(photo.src);
    el.lightboxCounter.textContent = `${lightboxIndex + 1} / ${lightboxList.length}`;
    const single = lightboxList.length <= 1;
    el.lightboxPrev.classList.toggle("hidden", single);
    el.lightboxNext.classList.toggle("hidden", single);
  }

  function closeLightbox() {
    el.lightbox.classList.add("hidden");
    if (el.personModal.classList.contains("hidden")) {
      document.body.style.overflow = "";
    }
  }

  function stepLightbox(delta) {
    if (!lightboxList.length) return;
    lightboxIndex = (lightboxIndex + delta + lightboxList.length) % lightboxList.length;
    updateLightbox();
  }

  el.personModalClose.addEventListener("click", closePersonModal);
  el.personModal.addEventListener("click", (e) => {
    if (e.target === el.personModal) closePersonModal();
  });

  el.lightboxClose.addEventListener("click", closeLightbox);
  el.lightboxPrev.addEventListener("click", () => stepLightbox(-1));
  el.lightboxNext.addEventListener("click", () => stepLightbox(1));
  el.lightbox.addEventListener("click", (e) => {
    if (e.target === el.lightbox) closeLightbox();
  });

  document.addEventListener("keydown", (e) => {
    if (!el.lightbox.classList.contains("hidden")) {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") stepLightbox(-1);
      if (e.key === "ArrowRight") stepLightbox(1);
    } else if (!el.personModal.classList.contains("hidden")) {
      if (e.key === "Escape") closePersonModal();
    }
  });

  renderHeroAndFooter();
  renderFamilyTree();
})();
