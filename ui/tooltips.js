// Обычные подсказки и списки источников живут вне прокручиваемых игровых панелей.
(() => {
    const lockDelay = 700;
    const anchors = ".stat-with-tip, .header-with-tip, .currency-with-tip";
    const layers = [];
    let root, owner, source, previousDescription, lockTimer, leaveTimer, branchTimer, replacement;
    let locked = false;
    const inside = el => el instanceof Node && (owner?.contains(el) || layers.some(layer => layer.contains(el)));

    function findSource(target) {
        if (target instanceof Element && target.closest(".tech-card button")) return null;
        let anchor = target instanceof Element && target.closest(anchors);
        while (anchor) {
            const tip = anchor.dataset.tipSource ? document.getElementById(anchor.dataset.tipSource)
                : anchor.querySelector(".stat-tip, .header-tip, .currency-tip");
            if (tip && (tip.textContent.trim() || tip.id === "tip-enhance" || anchor.dataset.tipSource)) return { anchor, tip };
            anchor = anchor.parentElement?.closest(anchors);
        }
        return null;
    }

    function trim(depth) {
        clearTimeout(branchTimer);
        while (layers.length > depth) {
            const child = layers.pop();
            child.trigger?.setAttribute("aria-expanded", "false");
            child.trigger?.removeAttribute("aria-controls");
            child.remove();
        }
    }

    function close() {
        clearTimeout(lockTimer);
        clearTimeout(leaveTimer);
        trim(1);
        root.hidden = true;
        root.classList.remove("is-locked", "is-waiting");
        if (owner?.isConnected) {
            if (previousDescription) owner.setAttribute("aria-describedby", previousDescription);
            else owner.removeAttribute("aria-describedby");
        }
        owner = source = null;
        replacement = null;
        locked = false;
    }

    function position(layer, anchor) {
        const child = layer !== root;
        const bounds = (child ? anchor : anchor.closest("[data-tooltip-group]") || anchor).getBoundingClientRect();
        const width = layer.offsetWidth, height = layer.offsetHeight;
        let x = bounds.left, y = bounds.bottom + 5;
        if (child) {
            const parentLayer = anchor.closest(".v2-floating-tooltip");
            const parent = parentLayer.getBoundingClientRect();
            const roomRight = innerWidth - parent.right;
            x = roomRight >= width + 10 || roomRight >= parent.left ? parent.right + 3 : parent.left - width - 3;
            y = bounds.top - 6;
            // Если справа кончился экран, не открываем третью колонку поверх первой.
            if (parentLayer.trigger) {
                const prev = parentLayer.trigger.closest(".v2-floating-tooltip").getBoundingClientRect();
                if (x < prev.right && x + width > prev.left) {
                    x = parent.left;
                    const above = parent.top - height - 3;
                    const badge = owner.getBoundingClientRect();
                    const coversBadge = x < badge.right && x + width > badge.left &&
                        above < badge.bottom && parent.top > badge.top;
                    y = above >= 8 && !coversBadge ? above : parent.bottom + 3;
                }
            }
            // При нехватке ширины оставляем родительскую строку над списком или под ним.
            if (Math.max(parent.left, roomRight) < width + 10) {
                const below = innerHeight - bounds.bottom;
                x = parent.left;
                layer.style.maxHeight = Math.max(70, Math.max(bounds.top, below) - 14) + "px";
                y = below >= bounds.top ? bounds.bottom + 4 : bounds.top - layer.offsetHeight - 4;
            }
        } else if (y + height > innerHeight - 8) {
            if (bounds.top > height + 12) y = bounds.top - height - 5;
            else if (bounds.right + width + 14 < innerWidth) x = bounds.right + 5;
            else if (bounds.left > width + 14) x = bounds.left - width - 5;
            else {
                const below = innerHeight - bounds.bottom;
                layer.style.maxHeight = Math.max(70, Math.max(bounds.top, below) - 14) + "px";
                y = below >= bounds.top ? bounds.bottom + 5 : bounds.top - layer.offsetHeight - 5;
            }
        }
        layer.style.left = Math.max(8, Math.min(x, innerWidth - width - 8)) + "px";
        layer.style.top = Math.max(8, Math.min(y, innerHeight - layer.offsetHeight - 8)) + "px";
    }

    function lock() {
        if (!owner || !root.classList.contains("modifier-list")) return;
        locked = true;
        clearTimeout(lockTimer);
        root.classList.remove("is-waiting");
        root.classList.add("is-locked");
    }

    function makeLayer(depth) {
        const layer = document.createElement("div");
        layer.id = "v2-floating-tooltip" + (depth ? "-" + depth : "");
        layer.className = "v2-floating-tooltip";
        layer.hidden = true;
        layers.push(layer);
        document.body.append(layer);
        return layer;
    }

    function fill(layer, rows) {
        layer.classList.add("modifier-list");
        layer.setAttribute("role", "group");
        layer.setAttribute("aria-label", layer.trigger?.textContent || "Источники показателя");
        const list = document.createDocumentFragment();
        for (const data of rows) {
            const link = document.createElement("a");
            link.className = "modifier-row";
            link.dataset.tone = data.tone;
            link.href = "wiki.html#" + data.topic;
            link.target = "_blank";
            link.rel = "noopener";
            const name = document.createElement("span");
            const value = document.createElement("span");
            name.textContent = data.label;
            value.textContent = data.value;
            link.append(name, value);
            if (data.children?.length) {
                link.subRows = data.children;
                link.setAttribute("aria-expanded", "false");
                link.setAttribute("aria-keyshortcuts", "ArrowRight");
            }
            list.append(link);
        }
        layer.replaceChildren(list);
        layer.scrollTop = 0;
    }

    function expand(link, focus) {
        clearTimeout(branchTimer);
        const parent = link.closest(".v2-floating-tooltip");
        const depth = layers.indexOf(parent) + 1;
        if (!depth || !locked) return;
        if (layers[depth]?.trigger !== link) {
            trim(depth);
            if (!link.subRows) return;
            const layer = makeLayer(depth);
            layer.trigger = link;
            layer.dataset.inModal = root.dataset.inModal;
            link.setAttribute("aria-expanded", "true");
            link.setAttribute("aria-controls", layer.id);
            fill(layer, link.subRows);
            layer.classList.add("is-locked");
            layer.hidden = false;
            position(layer, link);
        }
        if (focus) layers[depth]?.firstElementChild?.focus({preventScroll:true});
    }

    function render() {
        if (!owner) return;
        if ((!owner.isConnected || !source.isConnected) && replacement) {
            const match = findSource(replacement());
            if (match) attach(match.anchor, match.tip);
        }
        if (!owner.isConnected || !source.isConnected || !owner.getClientRects().length || !owner.matches(anchors)) return close();
        const modal = document.querySelector(".modal-overlay.active, .bulk-popup-overlay");
        if (modal && !modal.contains(owner)) return close();
        // После фиксации сохраняем снимок вплоть до ухода курсора, включая вложенные строки.
        if (locked) return;
        const rows = tipRowsFor(source);
        if (rows) {
            if (!rows.length) return close();
            fill(root, rows);
        } else {
            const blocks = [...source.querySelectorAll(".tip-flavor, .tip-mod")];
            const copy = (blocks.length ? blocks.map(node => node.textContent.trim()).join("\n") : source.textContent.trim()).replace(/\s+\|\s+/g, "\n");
            if (!copy) return close();
            root.classList.remove("modifier-list");
            root.setAttribute("role", "tooltip");
            root.removeAttribute("aria-label");
            if (root.textContent !== copy) root.textContent = copy;
        }
        root.hidden = false;
        root.classList.toggle("tech-card-tooltip", !!owner.closest(".tech-card"));
        root.style.maxHeight = "";
        root.dataset.inModal = modal ? "true" : "false";
        position(root, owner);
    }

    function attach(anchor, tip) {
        owner = anchor;
        source = tip;
        previousDescription = owner.getAttribute("aria-describedby");
        owner.setAttribute("aria-describedby", [previousDescription, root.id].filter(Boolean).join(" "));
        // Панели техник и заточки иногда перестраиваются при смене года.
        if (tip.id === "tip-enhance") {
            const id = _selectedArtifactId;
            replacement = () => _selectedArtifactId === id && document.querySelector(".enhance-chance");
        } else if (tip.classList.contains("tech-description")) {
            const id = anchor.id;
            replacement = () => document.getElementById(id);
        } else if (tip.classList.contains("tech-speed-tip") || tip.classList.contains("tech-condition-tip")) {
            const id = anchor.closest(".tech-card").id;
            const selector = tip.classList.contains("tech-condition-tip") ? ".tech-condition" : ".tech-xp-speed";
            replacement = () => document.getElementById(id)?.querySelector(selector);
        }
    }

    function show({anchor, tip}, immediate = false) {
        clearTimeout(leaveTimer);
        if (owner !== anchor || source !== tip) {
            close();
            attach(anchor, tip);
            render();
            if (owner && root.classList.contains("modifier-list") && !immediate) {
                // Перезапуск анимации также при быстром переходе с одного показателя на другой.
                void root.offsetWidth;
                root.classList.add("is-waiting");
                lockTimer = setTimeout(lock, lockDelay);
            }
        }
        if (immediate) lock();
    }

    function pointerOver(event) {
        if (event.pointerType === "touch" || !(event.target instanceof Element)) return;
        const target = event.target;
        if (target.closest(".tech-card button")) return close();
        if (owner?.matches(".tech-card") && target.closest(".tech-condition, .tech-xp-speed")) close();
        if (inside(target)) {
            clearTimeout(leaveTimer);
            const link = target.closest(".modifier-row");
            if (link && !link.contains(event.relatedTarget)) {
                clearTimeout(branchTimer);
                branchTimer = setTimeout(() => expand(link, false), 140);
            }
            return;
        }
        const match = findSource(target);
        if (!match) return;
        // Если курсор идёт через зазор к списку, не перехватываем его соседним показателем.
        const crossing = locked && layers.some(layer => {
            const rect = layer.getBoundingClientRect();
            return event.clientX >= rect.left - 7 && event.clientX <= rect.right + 7 &&
                event.clientY >= rect.top - 7 && event.clientY <= rect.bottom + 7;
        });
        if (crossing) {
            clearTimeout(leaveTimer);
            leaveTimer = setTimeout(() => {
                if (match.anchor.isConnected && match.anchor.matches(":hover")) show(match);
                else close();
            }, 160);
        } else show(match);
    }

    function keyDown(event) {
        if (!owner) return;
        const target = event.target;
        const link = target.closest(".modifier-row");
        if (event.key === "Escape") {
            if (link) owner.focus({preventScroll:true});
            close();
            return;
        }
        if (!root.classList.contains("modifier-list")) return;
        if (event.key === "Tab" && !event.shiftKey && owner.contains(target)) {
            event.preventDefault();
            lock();
            root.firstElementChild.focus({preventScroll:true});
        } else if (link && event.key === "ArrowRight" && link.subRows) {
            event.preventDefault();
            expand(link, true);
        } else if (link) {
            const layer = link.parentElement;
            const back = event.key === "ArrowLeft" || (event.key === "Tab" && event.shiftKey && !link.previousElementSibling);
            if (back) {
                event.preventDefault();
                (layer.trigger || owner).focus({preventScroll:true});
                if (layer !== root) trim(layers.indexOf(layer));
            } else if (event.key === "Tab" && !event.shiftKey && !link.nextElementSibling) {
                // Возвращаем Tab в порядок обхода интерфейса после последней строки.
                owner.focus({preventScroll:true});
                close();
            }
        }
    }

    window.refreshV2Tooltip = render;
    document.addEventListener("DOMContentLoaded", () => {
        root = makeLayer(0);
        document.addEventListener("pointerover", pointerOver);
        document.addEventListener("dragstart", close);
        document.addEventListener("pointerout", event => {
            if (!owner || event.pointerType === "touch" || !inside(event.target) || inside(event.relatedTarget)) return;
            if (!locked) return close();
            clearTimeout(leaveTimer);
            leaveTimer = setTimeout(close, 230);
        });
        document.addEventListener("focusin", event => {
            if (event.target.closest(".v2-floating-tooltip")) return;
            const match = findSource(event.target);
            if (match) show(match, true);
            else close();
        });
        document.addEventListener("focusout", event => {
            if (owner && !inside(event.relatedTarget)) close();
        });
        document.addEventListener("pointerdown", event => {
            if (!inside(event.target)) close();
            const link = event.target.closest(".modifier-row");
            if (link && event.pointerType === "touch" && link.subRows) {
                clearTimeout(branchTimer);
                branchTimer = setTimeout(() => {
                    if (locked && link.isConnected) {
                        link.suppressTap = true;
                        expand(link, false);
                    }
                }, 450);
            }
        }, true);
        for (const type of ["pointerup", "pointercancel"]) {
            document.addEventListener(type, event => {
                if (event.pointerType !== "touch") return;
                clearTimeout(branchTimer);
                const link = event.target.closest(".modifier-row");
                if (link?.suppressTap) setTimeout(() => { link.suppressTap = false; }, 400);
            }, true);
        }
        document.addEventListener("contextmenu", event => {
            if (event.pointerType === "touch" && event.target.closest(".modifier-row")?.subRows) event.preventDefault();
        });
        document.addEventListener("click", event => {
            const link = event.target.closest(".modifier-row");
            if (link?.suppressTap) {
                event.preventDefault();
                link.suppressTap = false;
                return;
            }
            if (event.target.closest("button, input, select, a, summary")) return;
            const match = findSource(event.target);
            if (match) show(match, true);
        });
        document.addEventListener("keydown", keyDown);
        document.addEventListener("scroll", event => {
            if (!owner) return;
            const depth = layers.indexOf(event.target);
            if (depth >= 0) trim(depth + 1);
            else if (event.target === document || event.target.contains(owner)) {
                const bounds = owner.getBoundingClientRect();
                const viewport = event.target === document ? {top: 0, bottom: innerHeight} : event.target.getBoundingClientRect();
                if (document.activeElement === owner && bounds.top >= viewport.top && bounds.bottom <= viewport.bottom) {
                    trim(1);
                    position(root, owner);
                } else close();
            }
        }, true);
        window.addEventListener("resize", close);
    });
})();
