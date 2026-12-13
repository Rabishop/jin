/* =========================================================
   极简纪念相册交互逻辑（纯原生 JS）
   ========================================================= */

(function () {
  const data = window.MEMORIAL_DATA;
  if (!data) return;

  let lightboxList = [];
  let lightboxIndex = 0;
  let treeFitMode = false;
  let touchStartX = 0;
  let touchStartY = 0;

  const el = {
    heroPortrait: document.getElementById("hero-portrait"),
    heroName: document.getElementById("hero-name"),
    heroDates: document.getElementById("hero-dates"),
    heroBio: document.getElementById("hero-bio"),
    treeHint: document.getElementById("tree-hint"),
    treeScrollWrap: document.getElementById("tree-scroll-wrap"),
    treeScaleBox: document.getElementById("tree-scale-box"),
    treeCanvas: document.getElementById("tree-canvas"),
    treeZoomNormal: document.getElementById("tree-zoom-normal"),
    treeZoomFit: document.getElementById("tree-zoom-fit"),
    openFamilyPhotosBtn: document.getElementById("open-family-photos-btn"),
    openOldPhotosBtn: document.getElementById("open-old-photos-btn"),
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

  function withVersion(path) {
    const encoded = encodeURI(path);
    if (location.protocol.startsWith("http") && data.version && !encoded.startsWith("data:")) {
      return `${encoded}?v=${encodeURIComponent(data.version)}`;
    }
    return encoded;
  }

  function getAvatarSrc(person) {
    return person.avatar ? withVersion(person.avatar) : makeFallbackAvatar(person.name);
  }

  function renderHeroAndFooter() {
    document.title = data.siteTitle;
    el.heroPortrait.src = data.honoree.portrait ? withVersion(data.honoree.portrait) : makeFallbackAvatar(data.honoree.name);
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

    requestAnimationFrame(() => {
      drawTreeConnectors();
      applyTreeScale(true);
    });
    window.addEventListener("resize", () => {
      applyTreeScale(false);
    });
  }

  function applyTreeScale(shouldCenter) {
    if (!el.treeScrollWrap || !el.treeScaleBox) return;

    // 先恢复 1:1 测量原始尺寸并绘制精准 SVG 连线
    el.treeCanvas.style.transform = "";
    el.treeCanvas.style.transformOrigin = "top left";
    el.treeScaleBox.style.width = "";
    el.treeScaleBox.style.height = "";

    drawTreeConnectors();

    const isMobile = window.innerWidth <= 820;
    if (el.treeHint) {
      el.treeHint.textContent = isMobile
        ? (treeFitMode ? "点击人物查看留影，可切换标准视图放大" : "左右滑动查看家族树 · 点击人物查看留影")
        : "点击人物，查看留影";
    }

    const naturalW = el.treeCanvas.scrollWidth;
    const naturalH = el.treeCanvas.scrollHeight;
    const wrapW = el.treeScrollWrap.clientWidth;

    if (isMobile && treeFitMode && naturalW > wrapW && wrapW > 0) {
      const scale = Math.max(0.24, (wrapW - 8) / naturalW);
      el.treeCanvas.style.transform = `scale(${scale})`;
      el.treeScaleBox.style.width = `${Math.ceil(naturalW * scale)}px`;
      el.treeScaleBox.style.height = `${Math.ceil(naturalH * scale)}px`;
      el.treeScrollWrap.scrollLeft = 0;
    } else if (shouldCenter && isMobile && naturalW > wrapW) {
      // 移动端默认将奶奶（陈玉英）居中显示
      const honoreeNode = el.treeCanvas.querySelector('.person-node.is-honoree');
      if (honoreeNode) {
        const canvasRect = el.treeCanvas.getBoundingClientRect();
        const nodeRect = honoreeNode.getBoundingClientRect();
        const nodeCenterX = nodeRect.left - canvasRect.left + nodeRect.width / 2;
        el.treeScrollWrap.scrollLeft = Math.max(0, nodeCenterX - wrapW / 2);
      } else {
        el.treeScrollWrap.scrollLeft = Math.max(0, (naturalW - wrapW) / 2);
      }
    }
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
    el.modalAvatar.classList.remove("hidden");
    el.modalAvatar.src = getAvatarSrc(person);
    el.modalAvatar.alt = person.name;
    el.modalName.textContent = person.name;
    el.modalSub.textContent = `共 ${photos.length} 张`;
    renderModalPhotos(photos, person.name);
  }

  function openAlbumModal(groupId, title) {
    const photos = getPhotosByPerson(groupId);
    el.modalAvatar.classList.add("hidden");
    el.modalName.textContent = title;
    el.modalSub.textContent = `共 ${photos.length} 张`;
    renderModalPhotos(photos, title);
  }

  function renderModalPhotos(photos, altLabel) {
    el.modalPhotosGrid.innerHTML = "";
    if (photos.length === 0) {
      el.modalPhotosGrid.innerHTML = `<div class="empty-state">暂未收录照片</div>`;
    } else {
      photos.forEach((photo, idx) => {
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = "photo-tile";
        const thumbUrl = withVersion(photo.thumb || photo.src);
        tile.innerHTML = `<img src="${thumbUrl}" alt="${escapeHtml(altLabel)}" loading="lazy" decoding="async">`;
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
    const fullUrl = withVersion(photo.src);
    const thumbUrl = photo.thumb ? withVersion(photo.thumb) : fullUrl;
    const currentIdx = lightboxIndex;

    // 先立刻展示已缓存的缩略图避免黑屏等待，后台加载完高清大图后无缝替换
    el.lightboxImg.src = thumbUrl;
    if (fullUrl !== thumbUrl) {
      const hd = new Image();
      hd.onload = () => {
        if (lightboxIndex === currentIdx && !el.lightbox.classList.contains("hidden")) {
          el.lightboxImg.src = fullUrl;
        }
      };
      hd.src = fullUrl;
    }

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

  if (el.openFamilyPhotosBtn) {
    el.openFamilyPhotosBtn.addEventListener("click", () => openAlbumModal("family_group", "全家福"));
  }

  if (el.openOldPhotosBtn) {
    el.openOldPhotosBtn.addEventListener("click", () => openAlbumModal("old_photos", "老照片"));
  }

  if (el.treeZoomNormal && el.treeZoomFit) {
    el.treeZoomNormal.addEventListener("click", () => {
      treeFitMode = false;
      el.treeZoomNormal.classList.add("active");
      el.treeZoomFit.classList.remove("active");
      applyTreeScale(true);
    });
    el.treeZoomFit.addEventListener("click", () => {
      treeFitMode = true;
      el.treeZoomFit.classList.add("active");
      el.treeZoomNormal.classList.remove("active");
      applyTreeScale(false);
    });
  }

  // 手机端大图灯箱左右滑动切图
  el.lightbox.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  }, { passive: true });

  el.lightbox.addEventListener("touchend", (e) => {
    if (e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      stepLightbox(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  renderHeroAndFooter();
  renderFamilyTree();
})();
