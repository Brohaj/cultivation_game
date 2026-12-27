Object.assign(game, {
    // Уже очищенные пилюли расходуются первыми, остальные готовятся по цене этого тела.
    getMoonRecipeCost({refined, dust}) {
        const missing = Math.max(0, refined - this.refinedPills);
        return { pills: missing * this.getRefineCount(), totalDust: dust + missing * this.getRefineCost(1) };
    },

    getMoonWorkshop() {
        const native = this.sect?.id === "moon_lake";
        const capacity = native ? MOON_CAPACITY[this.getSectRankIndex()] : 0;
        const f = this.flags;
        const sealed = native ? f.moonSealed || [] : [];
        const used = sealed.reduce((sum, item) => sum + MOON_BATCHES[item.id].slots, 0);
        const techniques = native ? this.techniques.map(id => TECHNIQUES.find(t => t.id === id))
            .filter(t => t && TECH_ASCEND_TABLE.some(row => row.from === TECHNIQUES_ORIGINAL_TIERS[t.id]))
            .map(t => ({ id: t.id, name: TECHNIQUES_ORIGINAL_NAMES[t.id] })) : [];
        const tasks = {
            ascend: [f.moonAscended, "Вознести технику в Озере"],
            guard: [f.moonSalvaged >= 3, "Разобрать артефакты в Озере · " + (f.moonSalvaged || 0) + "/3"],
            dao: [f.moonRuins >= 3, "Успешные походы в Руины в рядах Озера · " + (f.moonRuins || 0) + "/3"],
            extract: [f.moonTempered, "В Озере довести заточку до +5 или выше. Качество артефакта — от мистического."],
            breath: [f.moonAbyss >= 3, "Успешные походы в Бездну Демонов в рядах Озера · " + (f.moonAbyss || 0) + "/3"]
        };
        const recipes = Object.entries(MOON_BATCHES).map(([id, batch]) => {
            const [done, requirement] = tasks[id];
            const unlocked = native && !!done;
            const {pills, totalDust} = this.getMoonRecipeCost(batch);
            const canCraft = unlocked && !this.gameOver && !this.pendingRebirth && f.abyssDemonChoice !== "pending"
                && used + batch.slots <= capacity && (id !== "ascend" || techniques.length > 0)
                && sealed.filter(item => item.id === id).length < batch.limit
                && this.pills >= pills && this.artifactDust >= totalDust && this.daoEssence >= batch.essence;
            return { id, ...batch, pills, totalDust, requirement, unlocked, canCraft };
        });
        return { native, capacity, used, sealed, techniques, recipes };
    },

    craftMoonBatch(id, techId) {
        const workshop = this.getMoonWorkshop();
        const recipe = workshop.recipes.find(item => item.id === id);
        if (!recipe?.canCraft || (id === "ascend" && !workshop.techniques.some(t => t.id === techId))) return false;
        this.pills -= recipe.pills;
        this.refinedPills -= Math.min(this.refinedPills, recipe.refined);
        this.artifactDust -= recipe.totalDust;
        this.daoEssence -= recipe.essence;
        const batch = { id, count: recipe.count };
        if (id === "ascend") batch.techId = techId;
        (this.flags.moonSealed ??= []).push(batch);
        addLog(`Воск на печати Лунного Озера ещё тёплый. На следующую жизнь — «${recipe.name}» ×${batch.count}.`, "reward", { important: true });
        saveGame();
        updateUI();
        return true;
    },

    receiveMoonBatches(batches) {
        for (const batch of batches) {
            if (batch.id === "breath") this.grantSecondBreath();
            else (this.flags.moonStock ??= []).push({ ...batch });
        }
    },

    // В своей школе можно использовать экстракты сразу. Места освободятся,
    // но распечатанное в этой жизни больше не запечатать.
    openMoonExtracts() {
        if (this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending"
            || this.sect?.id !== "moon_lake" || this.getMoonSupply("extract")) return false;
        const i = this.flags.moonSealed?.findIndex(b => b.id === "extract") ?? -1;
        if (i < 0) return false;
        this.receiveMoonBatches(this.flags.moonSealed.splice(i, 1));
        addLog("Вы вскрыли партию Экстрактов Слияния и освободили два места в мастерской. Используйте экстракты до перерождения.", "system");
        saveGame();
        updateUI();
        return true;
    },

    getMoonStock() {
        return this.flags.moonStock || [];
    },

    getMoonSupply(id, techId) {
        let n = 0;
        for (const b of this.getMoonStock()) {
            if (b.id === id && (techId == null || b.techId === techId)) n += b.count;
        }
        return n;
    },

    // Владелец операции записывает итог вместе с предметом и всеми расходами.
    spendMoonSupply(id, techId) {
        if (this.gameOver || this.pendingRebirth || this.flags.abyssDemonChoice === "pending") return false;
        const stock = this.getMoonStock();
        const i = stock.findIndex(b => b.id === id && b.techId === techId && b.count > 0);
        if (i < 0) return false;
        if (--stock[i].count === 0) stock.splice(i, 1);
        return true;
    },

    getMoonDaoGain() {
        return Math.min(this.daoNeeded() / 2, this.getDaoProgressRoom());
    },

    drinkMoonDao() {
        const gain = this.getMoonDaoGain();
        if (gain <= 0 || !this.spendMoonSupply("dao")) return false;
        addLog(`Эликсир Постижения · ${this.formatDaoGain(this.addDaoProgress(gain))}`, "reward");
        saveGame();
        updateUI();
        return true;
    }
});

// Рецепты Лунного Озера. Расходники идут в дело при изготовлении.
// Запас, время до следующего срабатывания и действие Души остаются в этой жизни.
const MOON_RECIPES = {
    return: { name: "Лунное Возвращение", refined: 2, dust: 20 },
    soul:   { name: "Сохранение Души", refined: 1, dust: 15 },
    full:   { name: "Полная Луна", refined: 5, dust: 50 }
};

Object.assign(game, {
    getMoonReserve() {
        const native = this.sect?.id === "moon_lake";
        const reflected = this.sect?.id === "hidden_hermit" && this.getMirrorSect() === "moon_lake";
        const furnace = this.isFormationSelected("alchemyFurnace") ? this.formations.alchemyFurnace || 0 : 0;
        const capacity = native ? (furnace >= 10 ? 2 : 1) : reflected ? 1 : 0;
        // Если Воздух открылся после приготовления, Душа больше не нужна
        // и не занимает место перед следующей защитой.
        const queue = capacity ? (this.flags.moonReserve || []).filter(id =>
            id === "return" || (id === "soul" && native && this.getSpringLevel() !== 4)) : [];
        const cooldown = Math.max(0, (this.flags.moonReadyYear || 0) - this.years);
        const interval = native ? (furnace >= 15 ? 40 : 60) : 100;
        return { native, reflected, furnace, capacity, queue, cooldown, interval };
    },

    getFullMoonBaseCost(used) {
        if (used >= 2) return { refined: 12, dust: 120 };
        if (used === 1) return { refined: 8, dust: 80 };
        return { refined: MOON_RECIPES.full.refined, dust: MOON_RECIPES.full.dust };
    },

    getMoonRecipe(id) {
        if (!Object.hasOwn(MOON_RECIPES, id)) return null;
        const reserve = this.getMoonReserve();
        const recipe = { ...MOON_RECIPES[id] };
        if (reserve.reflected && id === "return") Object.assign(recipe, { refined: 3, dust: 30 });
        if (id === "full") Object.assign(recipe, this.getFullMoonBaseCost(this.flags.fullMoonUses || 0));
        const available = reserve.native || (reserve.reflected && id === "return");
        const dust = reserve.native && reserve.furnace >= 5 ? Math.ceil(recipe.dust * .9) : recipe.dust;
        const percent = reserve.furnace >= 20 ? 50 : 35;
        const needed = this.qiNeeded();
        // На Махаяне 88 200 000 × 0,35 в двоичной арифметике теряет единицу при округлении вниз.
        const gain = id === "full" && Number.isFinite(needed)
            ? Math.max(0, Math.min(needed - this.qi, Math.floor(needed * percent / 100))) : 0;
        const useful = id === "full" ? gain > 0
            : reserve.queue.length < reserve.capacity && (id !== "soul" || this.getSpringLevel() !== 4);
        const canCraft = available && useful && !this.gameOver && !this.pendingRebirth
            && this.refinedPills >= recipe.refined && this.artifactDust >= dust;
        return { ...recipe, id, dust, available, canCraft, fraction: percent / 100, gain };
    },

    craftMoonPill(id) {
        const recipe = this.getMoonRecipe(id);
        if (!recipe?.canCraft) return false;
        this.refinedPills -= recipe.refined;
        this.artifactDust -= recipe.dust;
        if (id === "full") {
            const gain = this.addQi(recipe.gain);
            this.flags.fullMoonUses = Math.min(2, (this.flags.fullMoonUses || 0) + 1);
            this.flags.pillsUsedTotal = (this.flags.pillsUsedTotal || 0) + 1;
            this.checkMilestonesById("first_pill");
            addLog(`«Полная Луна» вернула ${gain.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ци.`, "reward");
        } else {
            this.flags.moonReserve = [...this.getMoonReserve().queue, id];
            addLog(`Вы запасли пилюлю «${recipe.name}». При встрече с внутренним демоном пилюли срабатывают сами, по очереди.`, "system");
        }
        saveGame();
        updateUI();
        return true;
    },

    getReadyMoonDefense() {
        if (this.gameOver || this.pendingRebirth || !this.flags.demonFailsafeUsed || !this.flags.moonReserve?.length) return null;
        const { queue, cooldown, native } = this.getMoonReserve();
        if (cooldown > 0 || !queue.length) return null;
        if (queue[0] === "return") return "return";
        if (queue[0] === "soul" && native && !this.getMoonSoulProtection() && this.getSpringLevel() !== 4) return "soul";
        return null;
    },

    _spendMoonDefense() {
        const { queue, interval } = this.getMoonReserve();
        this.flags.moonReadyYear = this.years + interval;
        this.flags.moonReserve = queue.slice(1);
        this.flags.pillsUsedTotal = (this.flags.pillsUsedTotal || 0) + 1;
        this.checkMilestonesById("first_pill");
    },

    // Проверяется только после бесплатного отражения. Обычная цена провала остаётся.
    tryMoonDefense() {
        if (this.getReadyMoonDefense() !== "return") return false;
        this._spendMoonDefense();
        this.logPersonal("demon", "«Лунное Возвращение» отразило внутреннего демона. Ступень сохранена. Потери от самого провала остались.", "reward");
        return true;
    },

    getMoonSoulProtection() {
        const soul = this.flags.moonSoul;
        return soul && this.sect?.id === "moon_lake" && this.years < soul.until ? soul : null;
    },

    // Предпросмотр не тратит пилюлю и не меняет героя. Урон характеристикам
    // зависит от фактического падения, но отложенный долг Дао берём до защиты.
    applyMoonSetback(setback, originalLoss) {
        if (this.getReadyMoonDefense() !== "soul") return;
        const age = this.maxAgeWithoutBreath();
        if (!Number.isFinite(age) || (originalLoss === setback.lost && age <= setback.maxAge && !setback.daoLoss)) return;
        setback.moonSoul = {
            maxAge: age, daoLoss: setback.daoLoss, until: this.years + 500,
            realm: this.realmIndex, sub: this.subLevel
        };
        setback.maxAge = Math.max(setback.maxAge, age);
        setback.daoLoss = 0;
    },

    commitMoonSetback(setback) {
        if (!setback.moonSoul || this.getReadyMoonDefense() !== "soul") return;
        this._spendMoonDefense();
        this.flags.moonSoul = setback.moonSoul;
        this.logPersonal("demon", `«Сохранение Души» ограничило падение одной ступенью. Пилюля удержит прежний предел жизни до 500 лет. За это время вернитесь на ${setback.moonSoul.realm}.${setback.moonSoul.sub}, чтобы сохранить уровни Дао.`, "reward");
    },

    // Держим именно заработанные уровни, без выдачи новых. Если срок истёк
    // до возвращения, списываем только отложенную потерю. Новые откаты идут отдельно.
    tickMoonSoul() {
        const soul = this.flags.moonSoul;
        if (!soul) return;
        if (this.realmIndex > soul.realm || (this.realmIndex === soul.realm && this.subLevel >= soul.sub)) {
            delete this.flags.moonSoul;
            this.logPersonal("demon", `Вы вновь достигли ${soul.realm}.${soul.sub}. «Сохранение Души» больше не действует. Этот откат не стоил вам ни одного уровня Дао.`, "reward");
        } else if (this.years >= soul.until) {
            delete this.flags.moonSoul;
            const loss = Math.min(this.daoLevel, soul.daoLoss);
            this.daoLevel -= loss;
            this.daoProgress = Math.min(this.daoProgress, this.daoNeeded() - 1);
            this.logPersonal("demon", `Прошло 500 лет. «Сохранение Души» больше не удерживает прежний предел жизни.${loss ? ` Потеряно уровней Дао — ${loss}.` : ""}`, "danger");
        }
    }
});
