import { AudioController } from "@h5-games/canvas-kit";
import type {
  GameModule,
  GameRuntime,
  GameRuntimeContext,
  ShellCommand,
} from "@h5-games/contract";
import {
  bindSkinCssVars,
  createLotteryController,
  createSafeImage,
  type DomLotteryState,
} from "@h5-games/dom-kit";
import {
  propTapLotteryEngineParamsSchema,
  propTapLotteryManifest,
  resolvePropTapLotterySkin,
  type PropTapAnimPreset,
  type PropTapLotterySkinConfig,
} from "./manifest.js";

interface AnimPresetVisual {
  readonly animatingTransform: string;
  readonly defaultAlt: string;
  readonly defaultIdleHint: string;
  readonly defaultAnimatingHint: string;
}

const ANIM_PRESET_TABLE: Readonly<Record<PropTapAnimPreset, AnimPresetVisual>> =
  {
    shake: {
      animatingTransform: "scale(1.09) rotate(8deg)",
      defaultAlt: "糖果盲罐抽礼",
      defaultIdleHint: "摇晃盲罐 · 甜糖涌出即揭晓奖品",
      defaultAnimatingHint: "啵！满满甜蜜惊喜弹开",
    },
    fuse: {
      animatingTransform: "scale(1.12) rotate(-6deg)",
      defaultAlt: "新春点鞭炮",
      defaultIdleHint: "轻点引线 · 爆竹连响揭晓好礼",
      defaultAnimatingHint: "噼啪连响！新春福运爆开",
    },
    magic: {
      animatingTransform: "scale(1.1) translateY(-8px) rotate(-4deg)",
      defaultAlt: "魔法礼帽变奖",
      defaultIdleHint: "挥动魔术棒 · 丝绒礼帽变出大奖",
      defaultAnimatingHint: "星光闪耀！惊喜从礼帽飞出",
    },
    bloom: {
      animatingTransform: "scale(1.16) translateY(-6px)",
      defaultAlt: "浇水开好运花",
      defaultIdleHint: "轻触花苞浇水 · 花开即得专属礼",
      defaultAnimatingHint: "绽放啦！花瓣中藏着好礼",
    },
    bash: {
      animatingTransform: "scale(1.14) rotate(10deg)",
      defaultAlt: "派对皮纳塔",
      defaultIdleHint: "挥棒击打彩罐 · 彩纸飞舞赢好礼",
      defaultAnimatingHint: "砰！星光彩纸四溅开奖",
    },
    unlock: {
      animatingTransform: "scale(1.08) rotate(36deg)",
      defaultAlt: "金库密码开锁",
      defaultIdleHint: "旋转金库转盘 · 解锁重磅大奖",
      defaultAnimatingHint: "咔哒解锁！金库大门开启",
    },
    pour: {
      animatingTransform: "scale(1.1) rotate(-12deg)",
      defaultAlt: "摇茶兑盲杯",
      defaultIdleHint: "轻摇盲杯倾倒 · 奶盖揭晓免单礼",
      defaultAnimatingHint: "咕噜倒满！潮饮盲杯开奖",
    },
    crack: {
      animatingTransform: "scale(1.12) rotate(-8deg)",
      defaultAlt: "幸运饼干",
      defaultIdleHint: "轻掰幸运饼干 · 抽出鎏金福签",
      defaultAnimatingHint: "咔嚓！鎏金签文展开",
    },
    oyster: {
      animatingTransform: "scale(1.15) translateY(-6px)",
      defaultAlt: "深海开贝",
      defaultIdleHint: "轻启深海珠贝 · 珠光闪耀开礼",
      defaultAnimatingHint: "贝壳轻启！夜明珠流光显现",
    },
    vinyl: {
      animatingTransform: "scale(1.06) rotate(45deg)",
      defaultAlt: "黑胶点唱机",
      defaultIdleHint: "轻放唱针旋转 · 播报惊喜奖品",
      defaultAnimatingHint: "黑胶飞旋！幸运音轨开奖",
    },
    globe: {
      animatingTransform: "scale(1.1) rotate(10deg)",
      defaultAlt: "水晶雪球",
      defaultIdleHint: "摇动水晶雪球 · 金雪旋舞送礼",
      defaultAnimatingHint: "雪花漫舞！节日好礼浮现",
    },
    prism: {
      animatingTransform: "scale(1.18) rotate(8deg)",
      defaultAlt: "全息钻石水晶棱镜",
      defaultIdleHint: "发射极光束穿透棱镜 · 折射虹光开大奖",
      defaultAnimatingHint: "六色虹光折射全开 · 幻彩光谱解锁大奖...",
    },
    ribbon: {
      animatingTransform: "scale(1.08) translateY(-6px)",
      defaultAlt: "丝绒鎏金礼盒",
      defaultIdleHint: "轻拉鎏金缎带 · 打开尊享丝绒礼盒",
      defaultAnimatingHint: "缎带松开彩带纷飞 · 正在揭晓尊享好礼...",
    },
    pot: {
      animatingTransform: "scale(1.14) rotate(-7deg)",
      defaultAlt: "招财金灿聚宝盆",
      defaultIdleHint: "轻摇聚宝盆 · 金元宝满溢飞溅送厚礼",
      defaultAnimatingHint: "金元宝漫天飞溅 · 财源滚滚开奖中...",
    },
    seal: {
      animatingTransform: "scale(1.12) translateY(4px)",
      defaultAlt: "黄铜鎏金火漆印章",
      defaultIdleHint: "轻按黄铜印章 · 压印红蜡皇冠启封礼遇",
      defaultAnimatingHint: "红蜡压印成型 · 皇冠金辉启封典藏好礼...",
    },
    compass: {
      animatingTransform: "scale(1.08) rotate(180deg)",
      defaultAlt: "天宫星象黄铜罗盘",
      defaultIdleHint: "轻拨星辰磁针 · 定格十二星宫吉运",
      defaultAnimatingHint: "天宫星盘疾转中 · 锁定幸运星宫...",
    },
    lantern: {
      animatingTransform: "scale(1.11) translateY(-16px) rotate(3deg)",
      defaultAlt: "鎏金祈福天灯",
      defaultIdleHint: "轻点祈福天灯 · 放飞星夜揭晓好礼",
      defaultAnimatingHint: "天灯腾空升起 · 满载星辉祈愿开奖中...",
    },
    musicbox: {
      animatingTransform: "scale(1.09) rotate(24deg) translateY(-4px)",
      defaultAlt: "水晶发条八音盒",
      defaultIdleHint: "轻旋黄金发条 · 奏响水晶旋乐抽奖",
      defaultAnimatingHint: "清脆乐音流淌 · 水晶盒盖旋启开奖中...",
    },
    bottle: {
      animatingTransform: "scale(1.13) rotate(-14deg) translateY(-5px)",
      defaultAlt: "星海奇遇漂流瓶",
      defaultIdleHint: "轻拔软木瓶塞 · 拆阅星砂奇遇礼签",
      defaultAnimatingHint: "星砂漫出瓶口 · 蔚蓝奇遇礼笺展开中...",
    },
    drum: {
      animatingTransform: "scale(1.17) translateY(5px) rotate(-3deg)",
      defaultAlt: "国潮祥龙大鼓",
      defaultIdleHint: "挥槌击响祥龙鼓 · 鼓声震天赢重磅好礼",
      defaultAnimatingHint: "咚咚龙鼓雷鸣 · 金光四射揭晓好礼中...",
    },
    crane: {
      animatingTransform: "scale(1.14) translateY(-12px) rotate(-6deg)",
      defaultAlt: "金箔折纸千纸鹤",
      defaultIdleHint: "轻展金箔纸鹤 · 振翅拆开福运盲礼",
      defaultAnimatingHint: "金鹤展翅翱翔 · 福运折纸揭晓好礼中...",
    },
  };

export const propTapLotteryModule: GameModule = {
  manifest: propTapLotteryManifest,
  mount(context: GameRuntimeContext): GameRuntime {
    const doc = context.container.ownerDocument;
    const audio = new AudioController({ muted: context.muted });
    let destroyed = false;
    let skin: PropTapLotterySkinConfig = resolvePropTapLotterySkin(
      context.snapshot.skin,
    );

    const parsedParams = propTapLotteryEngineParamsSchema.safeParse(
      context.snapshot.engineParams,
    );
    const params = parsedParams.success
      ? parsedParams.data
      : { animPreset: "shake" as const };
    const presetVisual = ANIM_PRESET_TABLE[params.animPreset];
    const propAlt = params.propAlt ?? presetVisual.defaultAlt;
    const idleHint = params.idleHint ?? presetVisual.defaultIdleHint;
    const animatingHint =
      params.animatingHint ?? presetVisual.defaultAnimatingHint;

    const root = doc.createElement("div");
    root.setAttribute("data-anim-preset", params.animPreset);
    root.style.cssText =
      "position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;user-select:none;";

    const stageBtn = doc.createElement("button");
    stageBtn.type = "button";
    stageBtn.setAttribute("aria-label", skin.centerButtonText);
    stageBtn.style.cssText =
      "position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:240px;height:260px;border:none;background:transparent;cursor:pointer;padding:0;";

    const glow = doc.createElement("div");
    glow.style.cssText =
      "position:absolute;width:200px;height:200px;border-radius:999px;pointer-events:none;transition:transform 0.4s ease,opacity 0.4s ease;";
    stageBtn.appendChild(glow);

    const safeImg = createSafeImage(doc, {
      alt: propAlt,
      fallbackText: propAlt,
      imgStyle:
        "position:relative;width:196px;height:196px;object-fit:contain;transition:transform 0.36s cubic-bezier(0.22,1,0.36,1);",
      fallbackStyle:
        "position:relative;display:none;align-items:center;justify-content:center;width:144px;height:144px;border-radius:28px;font-weight:900;font-size:18px;color:#fffbeb;border:3px solid #facc15;",
    });
    stageBtn.appendChild(safeImg.img);
    stageBtn.appendChild(safeImg.fallback);

    const hint = doc.createElement("div");
    hint.style.cssText =
      "position:relative;padding:6px 14px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;";
    stageBtn.appendChild(hint);

    const syncView = (
      state: DomLotteryState,
      currentSkin: PropTapLotterySkinConfig,
    ): void => {
      bindSkinCssVars(root, {
        themePrimary: currentSkin.themePrimary,
        accentColor: currentSkin.accentColor,
        themeBgTop: currentSkin.themeBgTop,
        themeBgBottom: currentSkin.themeBgBottom,
      });
      stageBtn.setAttribute("aria-label", currentSkin.centerButtonText);
      glow.style.background = `radial-gradient(circle, ${currentSkin.accentColor}66 0%, rgba(0,0,0,0) 70%)`;
      safeImg.setFallbackStyle({
        background: currentSkin.themePrimary,
        borderColor: currentSkin.accentColor,
      });
      safeImg.setSrc(currentSkin.propImage);
      hint.style.background = `${currentSkin.themeBgBottom}cc`;
      hint.style.border = `1px solid ${currentSkin.accentColor}99`;
      hint.style.color = currentSkin.accentColor;

      if (state.kind === "animating") {
        safeImg.img.style.transform = presetVisual.animatingTransform;
        glow.style.transform = "scale(1.28)";
        hint.textContent = animatingHint;
      } else if (state.kind === "revealed") {
        safeImg.img.style.transform = "scale(1.06)";
        glow.style.transform = "scale(1.18)";
        hint.textContent =
          state.outcome.kind === "win" ? "恭喜中奖 · 正在开启礼单" : idleHint;
      } else if (state.kind === "requesting") {
        safeImg.img.style.transform = "scale(0.95)";
        glow.style.transform = "scale(1.05)";
        hint.textContent = "正在开启好运...";
      } else {
        safeImg.img.style.transform = "scale(1)";
        glow.style.transform = "scale(1)";
        hint.textContent = idleHint;
      }
    };

    const controller = createLotteryController({
      durationMs: params.revealDurationMs ?? 1300,
      onEmit: (event) => {
        if (destroyed) {
          return;
        }
        if (event.kind === "reveal_complete") {
          const state = controller.getState();
          if (state.kind === "revealed") {
            audio.play(state.outcome.kind === "win" ? "win" : "lose");
          }
        }
        context.emit(event);
      },
      onStateChange: (next) => {
        if (!destroyed) {
          syncView(next, skin);
        }
      },
    });

    stageBtn.addEventListener("click", () => {
      if (destroyed) {
        return;
      }
      void audio.unlock();
      if (controller.requestDraw()) {
        audio.play("tick");
      }
    });

    root.appendChild(stageBtn);
    context.container.textContent = "";
    context.container.appendChild(root);
    syncView(controller.getState(), skin);

    return {
      start(): void {
        if (!destroyed) {
          void audio.unlock();
          if (controller.requestDraw()) {
            audio.play("tick");
          }
        }
      },
      pause(): void {
        controller.setPaused(true);
      },
      resume(): void {
        controller.setPaused(false);
      },
      reset(): void {
        if (!destroyed) {
          controller.reset();
        }
      },
      setMuted(muted: boolean): void {
        audio.setMuted(muted);
      },
      applySkin(nextSkin: Readonly<Record<string, string>>): void {
        skin = resolvePropTapLotterySkin(nextSkin);
        syncView(controller.getState(), skin);
      },
      dispatch(command: ShellCommand): void {
        if (!destroyed) {
          controller.dispatch(command);
        }
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        controller.destroy();
        safeImg.destroy();
        void audio.dispose();
        if (root.parentElement === context.container) {
          context.container.removeChild(root);
        }
      },
    };
  },
};

export {
  DEFAULT_PROP_TAP_LOTTERY_SKIN,
  propTapAnimPresetSchema,
  propTapLotteryEngineParamsSchema,
  engineParamsSchema,
  propTapLotteryManifest,
  resolvePropTapLotterySkin,
  type PropTapAnimPreset,
  type PropTapLotteryEngineParams,
  type PropTapLotterySkinConfig,
} from "./manifest.js";
