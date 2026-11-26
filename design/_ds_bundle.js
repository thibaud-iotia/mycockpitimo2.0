/* @ds-bundle: {"format":4,"namespace":"CertflixDesignSystem_0dfe93","components":[{"name":"CertCard","sourcePath":"components/certification/CertCard.jsx"},{"name":"CloudBadge","sourcePath":"components/certification/CloudBadge.jsx"},{"name":"ExamTimer","sourcePath":"components/certification/ExamTimer.jsx"},{"name":"ProgressRing","sourcePath":"components/certification/ProgressRing.jsx"},{"name":"Avatar","sourcePath":"components/data-display/Avatar.jsx"},{"name":"Badge","sourcePath":"components/data-display/Badge.jsx"},{"name":"Card","sourcePath":"components/data-display/Card.jsx"},{"name":"StatCard","sourcePath":"components/data-display/StatCard.jsx"},{"name":"Tag","sourcePath":"components/data-display/Tag.jsx"},{"name":"Dialog","sourcePath":"components/feedback/Dialog.jsx"},{"name":"ProgressBar","sourcePath":"components/feedback/ProgressBar.jsx"},{"name":"Tooltip","sourcePath":"components/feedback/Tooltip.jsx"},{"name":"Button","sourcePath":"components/forms/Button.jsx"},{"name":"Checkbox","sourcePath":"components/forms/Checkbox.jsx"},{"name":"IconButton","sourcePath":"components/forms/IconButton.jsx"},{"name":"Input","sourcePath":"components/forms/Input.jsx"},{"name":"Radio","sourcePath":"components/forms/Radio.jsx"},{"name":"Select","sourcePath":"components/forms/Select.jsx"},{"name":"Switch","sourcePath":"components/forms/Switch.jsx"},{"name":"Tabs","sourcePath":"components/navigation/Tabs.jsx"}],"sourceHashes":{"components/certification/CertCard.jsx":"b8e891b14757","components/certification/CloudBadge.jsx":"dc619e78195e","components/certification/ExamTimer.jsx":"05501856725c","components/certification/ProgressRing.jsx":"65a45d15ddfb","components/data-display/Avatar.jsx":"e3e4b0468735","components/data-display/Badge.jsx":"17b3629dd1e8","components/data-display/Card.jsx":"cbbe4596a41b","components/data-display/StatCard.jsx":"dec84e4ff1a5","components/data-display/Tag.jsx":"407ba61ab8b6","components/feedback/Dialog.jsx":"a75106ece484","components/feedback/ProgressBar.jsx":"908b234f11bc","components/feedback/Tooltip.jsx":"6fa814e49640","components/forms/Button.jsx":"e42b7b30fce0","components/forms/Checkbox.jsx":"3217b57aeafc","components/forms/IconButton.jsx":"e0578b254f56","components/forms/Input.jsx":"faf1391a315f","components/forms/Radio.jsx":"fcceb06e08ad","components/forms/Select.jsx":"541cd6456792","components/forms/Switch.jsx":"814f0de1e528","components/navigation/Tabs.jsx":"76aaa61cf475","ui_kits/learner-app/parts.jsx":"9aebb910e359","ui_kits/marketing/parts.jsx":"95c817c016ad"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.CertflixDesignSystem_0dfe93 = window.CertflixDesignSystem_0dfe93 || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// components/certification/CloudBadge.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const providers = {
  gcp: {
    label: "GCP",
    full: "Google Cloud",
    color: "var(--gcp)",
    glyph: "GCP"
  },
  aws: {
    label: "AWS",
    full: "AWS",
    color: "var(--aws)",
    glyph: "AWS"
  },
  azure: {
    label: "Azure",
    full: "Microsoft Azure",
    color: "var(--azure)",
    glyph: "AZ"
  }
};
function CloudBadge({
  provider = "gcp",
  size = "md",
  showLabel = true,
  style,
  ...rest
}) {
  const p = providers[provider] || providers.gcp;
  const dims = {
    sm: 24,
    md: 32,
    lg: 44
  };
  const d = dims[size] || dims.md;
  return /*#__PURE__*/React.createElement("span", _extends({
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("span", {
    style: {
      width: d,
      height: d,
      borderRadius: "var(--radius-sm)",
      flexShrink: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: p.color,
      color: "#fff",
      fontFamily: "var(--font-display)",
      fontWeight: 700,
      fontSize: d * 0.34,
      letterSpacing: "-0.02em"
    }
  }, p.glyph), showLabel && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-body-sm)",
      fontWeight: 600,
      color: "var(--text-heading)"
    }
  }, p.full));
}
Object.assign(__ds_scope, { CloudBadge });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/certification/CloudBadge.jsx", error: String((e && e.message) || e) }); }

// components/certification/ExamTimer.jsx
try { (() => {
const {
  useEffect,
  useRef,
  useState
} = React;
function fmt(s) {
  const m = Math.floor(s / 60),
    sec = s % 60;
  return String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0");
}
function ExamTimer({
  seconds = 5400,
  running = true,
  warnAt = 300,
  onExpire,
  style
}) {
  const [left, setLeft] = useState(seconds);
  const cb = useRef(onExpire);
  cb.current = onExpire;
  useEffect(() => {
    setLeft(seconds);
  }, [seconds]);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft(v => {
      if (v <= 1) {
        clearInterval(id);
        cb.current && cb.current();
        return 0;
      }
      return v - 1;
    }), 1000);
    return () => clearInterval(id);
  }, [running]);
  const warn = left <= warnAt;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: "10px",
      padding: "8px 16px",
      borderRadius: "var(--radius-pill)",
      background: warn ? "var(--danger-subtle)" : "var(--surface-card)",
      border: "1px solid " + (warn ? "var(--danger)" : "var(--border)"),
      transition: "all var(--dur-base) var(--ease-out)",
      ...style
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 8,
      height: 8,
      borderRadius: "50%",
      background: warn ? "var(--danger)" : "var(--accent)",
      animation: warn ? "cf-pulse 1s var(--ease-in-out) infinite" : "none"
    }
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-mono)",
      fontSize: "var(--fs-h4)",
      fontWeight: 600,
      fontVariantNumeric: "tabular-nums",
      color: warn ? "var(--danger)" : "var(--text-heading)",
      letterSpacing: "0.02em"
    }
  }, fmt(left)), /*#__PURE__*/React.createElement("style", null, "@keyframes cf-pulse{0%,100%{opacity:1}50%{opacity:.35}}"));
}
Object.assign(__ds_scope, { ExamTimer });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/certification/ExamTimer.jsx", error: String((e && e.message) || e) }); }

// components/certification/ProgressRing.jsx
try { (() => {
function ProgressRing({
  value = 0,
  size = 88,
  stroke = 8,
  tone = "brand",
  label,
  sublabel,
  style
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const offset = c - pct / 100 * c;
  const gid = "cf-ring-" + tone;
  const stops = {
    brand: ["#FF5A70", "#F5254A"],
    accent: ["#2FE3A6", "#0BB77C"],
    amber: ["#FFC24B", "#F5A623"]
  }[tone] || ["#FF5A70", "#F5254A"];
  return /*#__PURE__*/React.createElement("div", {
    style: {
      position: "relative",
      width: size,
      height: size,
      ...style
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: size,
    height: size,
    style: {
      transform: "rotate(-90deg)"
    }
  }, /*#__PURE__*/React.createElement("defs", null, /*#__PURE__*/React.createElement("linearGradient", {
    id: gid,
    x1: "0",
    y1: "0",
    x2: "1",
    y2: "1"
  }, /*#__PURE__*/React.createElement("stop", {
    offset: "0%",
    stopColor: stops[0]
  }), /*#__PURE__*/React.createElement("stop", {
    offset: "100%",
    stopColor: stops[1]
  }))), /*#__PURE__*/React.createElement("circle", {
    cx: size / 2,
    cy: size / 2,
    r: r,
    fill: "none",
    stroke: "var(--surface-inset)",
    strokeWidth: stroke
  }), /*#__PURE__*/React.createElement("circle", {
    cx: size / 2,
    cy: size / 2,
    r: r,
    fill: "none",
    stroke: "url(#" + gid + ")",
    strokeWidth: stroke,
    strokeLinecap: "round",
    strokeDasharray: c,
    strokeDashoffset: offset,
    style: {
      transition: "stroke-dashoffset var(--dur-slow) var(--ease-out)"
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 0
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-display)",
      fontWeight: 700,
      fontSize: size * 0.26,
      color: "var(--text-heading)",
      lineHeight: 1
    }
  }, label ?? Math.round(pct) + "%"), sublabel && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-body)",
      fontSize: 10,
      color: "var(--text-muted)",
      marginTop: 2
    }
  }, sublabel)));
}
Object.assign(__ds_scope, { ProgressRing });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/certification/ProgressRing.jsx", error: String((e && e.message) || e) }); }

// components/data-display/Avatar.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const sizes = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 56,
  xl: 72
};
function Avatar({
  src,
  name = "",
  size = "md",
  ring = false,
  style,
  ...rest
}) {
  const dim = sizes[size] || sizes.md;
  const initials = name.split(" ").map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return /*#__PURE__*/React.createElement("span", _extends({
    style: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      width: dim,
      height: dim,
      borderRadius: "50%",
      overflow: "hidden",
      flexShrink: 0,
      background: src ? "var(--surface-card-hi)" : "var(--grad-brand)",
      color: "#fff",
      fontFamily: "var(--font-display)",
      fontWeight: 600,
      fontSize: dim * 0.36,
      border: ring ? "2px solid var(--brand)" : "none",
      boxShadow: ring ? "0 0 0 2px var(--surface-page)" : "none",
      ...style
    }
  }, rest), src ? /*#__PURE__*/React.createElement("img", {
    src: src,
    alt: name,
    style: {
      width: "100%",
      height: "100%",
      objectFit: "cover"
    }
  }) : initials || "?");
}
Object.assign(__ds_scope, { Avatar });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/data-display/Avatar.jsx", error: String((e && e.message) || e) }); }

// components/data-display/Badge.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const tones = {
  neutral: {
    bg: "var(--surface-card-hi)",
    fg: "var(--text-body)",
    bd: "var(--border)"
  },
  brand: {
    bg: "var(--brand-subtle)",
    fg: "var(--brand)",
    bd: "transparent"
  },
  success: {
    bg: "var(--accent-subtle)",
    fg: "var(--accent)",
    bd: "transparent"
  },
  warning: {
    bg: "var(--warning-subtle)",
    fg: "var(--warning)",
    bd: "transparent"
  },
  danger: {
    bg: "var(--danger-subtle)",
    fg: "var(--danger)",
    bd: "transparent"
  },
  info: {
    bg: "var(--info-subtle)",
    fg: "var(--info)",
    bd: "transparent"
  }
};
function Badge({
  children,
  tone = "neutral",
  dot = false,
  style,
  ...rest
}) {
  const t = tones[tone] || tones.neutral;
  return /*#__PURE__*/React.createElement("span", _extends({
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "3px 10px",
      borderRadius: "var(--radius-pill)",
      background: t.bg,
      color: t.fg,
      border: "1px solid " + t.bd,
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-caption)",
      fontWeight: 600,
      lineHeight: 1.4,
      whiteSpace: "nowrap",
      ...style
    }
  }, rest), dot && /*#__PURE__*/React.createElement("span", {
    style: {
      width: 6,
      height: 6,
      borderRadius: "50%",
      background: "currentColor"
    }
  }), children);
}
Object.assign(__ds_scope, { Badge });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/data-display/Badge.jsx", error: String((e && e.message) || e) }); }

// components/data-display/Card.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function Card({
  children,
  interactive = false,
  padding = "var(--space-6)",
  style,
  onClick,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("div", _extends({
    onClick: onClick,
    style: {
      background: "var(--surface-card)",
      border: "1px solid var(--border-subtle)",
      borderRadius: "var(--radius-lg)",
      padding,
      boxShadow: "var(--shadow-sm)",
      transition: "transform var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out), border-color var(--dur-base) var(--ease-out)",
      cursor: interactive ? "pointer" : "default",
      ...style
    },
    onMouseEnter: e => {
      if (interactive) {
        e.currentTarget.style.transform = "translateY(-3px)";
        e.currentTarget.style.boxShadow = "var(--shadow-lg)";
        e.currentTarget.style.borderColor = "var(--border-strong)";
      }
    },
    onMouseLeave: e => {
      if (interactive) {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "var(--shadow-sm)";
        e.currentTarget.style.borderColor = "var(--border-subtle)";
      }
    }
  }, rest), children);
}
Object.assign(__ds_scope, { Card });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/data-display/Card.jsx", error: String((e && e.message) || e) }); }

// components/data-display/StatCard.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function StatCard({
  label,
  value,
  delta,
  deltaTone = "success",
  icon,
  style,
  ...rest
}) {
  const toneColor = {
    success: "var(--accent)",
    danger: "var(--danger)",
    neutral: "var(--text-muted)"
  }[deltaTone];
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      background: "var(--surface-card)",
      border: "1px solid var(--border-subtle)",
      borderRadius: "var(--radius-lg)",
      padding: "var(--space-5)",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-caption)",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--text-muted)"
    }
  }, label), icon && /*#__PURE__*/React.createElement("span", {
    style: {
      color: "var(--brand)",
      display: "flex"
    }
  }, icon)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      gap: "10px"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-display)",
      fontSize: "var(--fs-h1)",
      fontWeight: 700,
      color: "var(--text-heading)",
      letterSpacing: "-0.02em",
      lineHeight: 1
    }
  }, value), delta && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-body-sm)",
      fontWeight: 600,
      color: toneColor
    }
  }, delta)));
}
Object.assign(__ds_scope, { StatCard });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/data-display/StatCard.jsx", error: String((e && e.message) || e) }); }

// components/data-display/Tag.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function Tag({
  children,
  onRemove,
  color,
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement("span", _extends({
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "5px 10px",
      borderRadius: "var(--radius-sm)",
      background: "var(--surface-card-hi)",
      border: "1px solid var(--border)",
      color: "var(--text-body)",
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-body-sm)",
      fontWeight: 500,
      ...style
    }
  }, rest), color && /*#__PURE__*/React.createElement("span", {
    style: {
      width: 8,
      height: 8,
      borderRadius: "2px",
      background: color
    }
  }), children, onRemove && /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: onRemove,
    "aria-label": "Remove",
    style: {
      border: "none",
      background: "transparent",
      color: "var(--text-muted)",
      cursor: "pointer",
      padding: 0,
      display: "flex",
      fontSize: 14,
      lineHeight: 1
    }
  }, "\xD7"));
}
Object.assign(__ds_scope, { Tag });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/data-display/Tag.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Dialog.jsx
try { (() => {
function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 460
}) {
  if (!open) return null;
  return /*#__PURE__*/React.createElement("div", {
    onClick: onClose,
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 100,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "var(--surface-overlay)",
      backdropFilter: "blur(6px)",
      padding: "24px",
      animation: "cf-fade var(--dur-base) var(--ease-out)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    onClick: e => e.stopPropagation(),
    role: "dialog",
    "aria-modal": "true",
    style: {
      width: "100%",
      maxWidth: width,
      background: "var(--surface-raised)",
      border: "1px solid var(--border)",
      borderRadius: "var(--radius-xl)",
      boxShadow: "var(--shadow-xl)",
      padding: "var(--space-8)",
      animation: "cf-pop var(--dur-base) var(--ease-spring)"
    }
  }, title && /*#__PURE__*/React.createElement("h2", {
    style: {
      margin: 0,
      fontFamily: "var(--font-display)",
      fontSize: "var(--fs-h3)",
      fontWeight: 700,
      color: "var(--text-heading)",
      letterSpacing: "-0.01em"
    }
  }, title), description && /*#__PURE__*/React.createElement("p", {
    style: {
      margin: "10px 0 0",
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-body-sm)",
      color: "var(--text-muted)",
      lineHeight: 1.6
    }
  }, description), children && /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: "var(--space-6)"
    }
  }, children), footer && /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: "var(--space-8)",
      display: "flex",
      gap: "10px",
      justifyContent: "flex-end"
    }
  }, footer), /*#__PURE__*/React.createElement("style", null, "@keyframes cf-fade{from{opacity:0}to{opacity:1}}@keyframes cf-pop{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}")));
}
Object.assign(__ds_scope, { Dialog });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Dialog.jsx", error: String((e && e.message) || e) }); }

// components/feedback/ProgressBar.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function ProgressBar({
  value = 0,
  max = 100,
  tone = "brand",
  size = "md",
  showLabel = false,
  style,
  ...rest
}) {
  const pct = Math.max(0, Math.min(100, value / max * 100));
  const heights = {
    sm: 6,
    md: 10,
    lg: 14
  };
  const fill = {
    brand: "var(--grad-brand)",
    accent: "var(--grad-accent)",
    amber: "linear-gradient(90deg,#FFC24B,#F5A623)"
  }[tone] || "var(--grad-brand)";
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      ...style
    }
  }, rest), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      height: heights[size],
      background: "var(--surface-inset)",
      borderRadius: "var(--radius-pill)",
      overflow: "hidden",
      boxShadow: "inset 0 0 0 1px var(--border-subtle)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: pct + "%",
      height: "100%",
      background: fill,
      borderRadius: "var(--radius-pill)",
      transition: "width var(--dur-slow) var(--ease-out)"
    }
  })), showLabel && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-mono)",
      fontSize: "var(--fs-caption)",
      fontWeight: 500,
      color: "var(--text-body)",
      minWidth: 38,
      textAlign: "right"
    }
  }, Math.round(pct), "%"));
}
Object.assign(__ds_scope, { ProgressBar });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/ProgressBar.jsx", error: String((e && e.message) || e) }); }

// components/certification/CertCard.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function CertCard({
  title,
  provider = "gcp",
  level = "Associate",
  modules,
  hours,
  progress = null,
  status = null,
  onClick,
  style,
  ...rest
}) {
  const statusMap = {
    certified: {
      tone: "success",
      label: "Certified"
    },
    "in-progress": {
      tone: "brand",
      label: "In progress"
    },
    new: {
      tone: "info",
      label: "New"
    }
  };
  const st = status && statusMap[status];
  return /*#__PURE__*/React.createElement("div", _extends({
    onClick: onClick,
    style: {
      display: "flex",
      flexDirection: "column",
      gap: "16px",
      background: "var(--surface-card)",
      border: "1px solid var(--border-subtle)",
      borderRadius: "var(--radius-lg)",
      padding: "var(--space-5)",
      overflow: "hidden",
      cursor: onClick ? "pointer" : "default",
      position: "relative",
      transition: "transform var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out), border-color var(--dur-base) var(--ease-out)",
      ...style
    },
    onMouseEnter: e => {
      if (onClick) {
        e.currentTarget.style.transform = "translateY(-3px)";
        e.currentTarget.style.boxShadow = "var(--shadow-lg)";
        e.currentTarget.style.borderColor = "var(--border-strong)";
      }
    },
    onMouseLeave: e => {
      if (onClick) {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "none";
        e.currentTarget.style.borderColor = "var(--border-subtle)";
      }
    }
  }, rest), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 12
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.CloudBadge, {
    provider: provider,
    showLabel: false,
    size: "lg"
  }), st && /*#__PURE__*/React.createElement(__ds_scope.Badge, {
    tone: st.tone,
    dot: status === "in-progress"
  }, st.label)), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-caption)",
      fontWeight: 700,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--text-muted)",
      marginBottom: 6
    }
  }, level), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: "var(--font-display)",
      fontSize: "var(--fs-h4)",
      fontWeight: 700,
      color: "var(--text-heading)",
      letterSpacing: "-0.01em",
      lineHeight: 1.2
    }
  }, title)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: "16px",
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-caption)",
      color: "var(--text-muted)"
    }
  }, modules != null && /*#__PURE__*/React.createElement("span", null, modules, " modules"), hours != null && /*#__PURE__*/React.createElement("span", null, hours, "h")), progress != null && /*#__PURE__*/React.createElement(__ds_scope.ProgressBar, {
    value: progress,
    tone: progress >= 100 ? "accent" : "brand",
    size: "sm",
    showLabel: true
  }));
}
Object.assign(__ds_scope, { CertCard });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/certification/CertCard.jsx", error: String((e && e.message) || e) }); }

// components/feedback/Tooltip.jsx
try { (() => {
const {
  useState
} = React;
function Tooltip({
  label,
  children,
  placement = "top",
  style
}) {
  const [open, setOpen] = useState(false);
  const pos = {
    top: {
      bottom: "calc(100% + 8px)",
      left: "50%",
      transform: "translateX(-50%)"
    },
    bottom: {
      top: "calc(100% + 8px)",
      left: "50%",
      transform: "translateX(-50%)"
    },
    left: {
      right: "calc(100% + 8px)",
      top: "50%",
      transform: "translateY(-50%)"
    },
    right: {
      left: "calc(100% + 8px)",
      top: "50%",
      transform: "translateY(-50%)"
    }
  }[placement];
  return /*#__PURE__*/React.createElement("span", {
    style: {
      position: "relative",
      display: "inline-flex",
      ...style
    },
    onMouseEnter: () => setOpen(true),
    onMouseLeave: () => setOpen(false),
    onFocus: () => setOpen(true),
    onBlur: () => setOpen(false)
  }, children, /*#__PURE__*/React.createElement("span", {
    role: "tooltip",
    style: {
      position: "absolute",
      ...pos,
      whiteSpace: "nowrap",
      zIndex: 50,
      background: "var(--ink-700)",
      color: "var(--text-hi)",
      border: "1px solid var(--border)",
      padding: "6px 10px",
      borderRadius: "var(--radius-sm)",
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-caption)",
      fontWeight: 500,
      boxShadow: "var(--shadow-md)",
      opacity: open ? 1 : 0,
      pointerEvents: "none",
      transition: "opacity var(--dur-fast) var(--ease-out)"
    }
  }, label));
}
Object.assign(__ds_scope, { Tooltip });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/feedback/Tooltip.jsx", error: String((e && e.message) || e) }); }

// components/forms/Button.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const sizes = {
  sm: {
    height: "var(--control-sm)",
    padding: "0 14px",
    fontSize: "var(--fs-body-sm)",
    radius: "var(--radius-sm)",
    gap: "6px"
  },
  md: {
    height: "var(--control-md)",
    padding: "0 20px",
    fontSize: "var(--fs-body-sm)",
    radius: "var(--radius-md)",
    gap: "8px"
  },
  lg: {
    height: "var(--control-lg)",
    padding: "0 28px",
    fontSize: "var(--fs-body)",
    radius: "var(--radius-md)",
    gap: "10px"
  }
};
const variants = {
  primary: {
    background: "var(--grad-brand)",
    color: "var(--brand-on)",
    border: "1px solid transparent",
    boxShadow: "var(--glow-brand)"
  },
  accent: {
    background: "var(--grad-accent)",
    color: "#04150E",
    border: "1px solid transparent",
    boxShadow: "var(--glow-accent)"
  },
  secondary: {
    background: "var(--surface-card-hi)",
    color: "var(--text-heading)",
    border: "1px solid var(--border)",
    boxShadow: "none"
  },
  ghost: {
    background: "transparent",
    color: "var(--text-heading)",
    border: "1px solid transparent",
    boxShadow: "none"
  },
  outline: {
    background: "transparent",
    color: "var(--brand)",
    border: "1px solid var(--brand)",
    boxShadow: "none"
  }
};
function Button({
  children,
  variant = "primary",
  size = "md",
  block = false,
  leftIcon,
  rightIcon,
  disabled = false,
  type = "button",
  onClick,
  style,
  ...rest
}) {
  const s = sizes[size] || sizes.md;
  const v = variants[variant] || variants.primary;
  return /*#__PURE__*/React.createElement("button", _extends({
    type: type,
    disabled: disabled,
    onClick: onClick,
    style: {
      display: block ? "flex" : "inline-flex",
      width: block ? "100%" : "auto",
      alignItems: "center",
      justifyContent: "center",
      gap: s.gap,
      height: s.height,
      padding: s.padding,
      fontFamily: "var(--font-body)",
      fontSize: s.fontSize,
      fontWeight: 600,
      lineHeight: 1,
      letterSpacing: "-0.005em",
      borderRadius: s.radius,
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.45 : 1,
      transition: "transform var(--dur-fast) var(--ease-out), filter var(--dur-fast) var(--ease-out), background var(--dur-fast) var(--ease-out)",
      whiteSpace: "nowrap",
      ...v,
      ...style
    },
    onMouseDown: e => {
      if (!disabled) e.currentTarget.style.transform = "scale(0.97)";
    },
    onMouseUp: e => {
      e.currentTarget.style.transform = "scale(1)";
    },
    onMouseLeave: e => {
      e.currentTarget.style.transform = "scale(1)";
      e.currentTarget.style.filter = "none";
    },
    onMouseEnter: e => {
      if (!disabled) e.currentTarget.style.filter = variant === "secondary" || variant === "ghost" ? "brightness(1.15)" : "brightness(1.08)";
    }
  }, rest), leftIcon, children, rightIcon);
}
Object.assign(__ds_scope, { Button });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Button.jsx", error: String((e && e.message) || e) }); }

// components/forms/Checkbox.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function Checkbox({
  label,
  checked,
  defaultChecked,
  onChange,
  disabled = false,
  id,
  style,
  ...rest
}) {
  const cid = id || (label ? "cb-" + label.replace(/\s+/g, "-").toLowerCase() : undefined);
  return /*#__PURE__*/React.createElement("label", {
    htmlFor: cid,
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: "10px",
      cursor: disabled ? "not-allowed" : "pointer",
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-body-sm)",
      color: "var(--text-body)",
      opacity: disabled ? 0.5 : 1,
      ...style
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      position: "relative",
      width: 20,
      height: 20,
      flexShrink: 0
    }
  }, /*#__PURE__*/React.createElement("input", _extends({
    id: cid,
    type: "checkbox",
    checked: checked,
    defaultChecked: defaultChecked,
    onChange: onChange,
    disabled: disabled,
    style: {
      position: "absolute",
      opacity: 0,
      width: 20,
      height: 20,
      margin: 0,
      cursor: "inherit"
    }
  }, rest)), /*#__PURE__*/React.createElement("span", {
    className: "cf-box",
    style: {
      position: "absolute",
      inset: 0,
      borderRadius: "6px",
      border: "1.5px solid var(--border-strong)",
      background: "var(--surface-inset)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transition: "all var(--dur-fast) var(--ease-out)"
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: "12",
    height: "12",
    viewBox: "0 0 12 12",
    fill: "none",
    style: {
      opacity: checked ?? defaultChecked ? 1 : 0,
      transition: "opacity var(--dur-fast)"
    }
  }, /*#__PURE__*/React.createElement("path", {
    d: "M2 6.2 4.6 9 10 3",
    stroke: "#fff",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  })))), label);
}
Object.assign(__ds_scope, { Checkbox });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Checkbox.jsx", error: String((e && e.message) || e) }); }

// components/forms/IconButton.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const sizes = {
  sm: 34,
  md: 42,
  lg: 52
};
function IconButton({
  children,
  label,
  variant = "ghost",
  size = "md",
  disabled = false,
  onClick,
  style,
  ...rest
}) {
  const dim = sizes[size] || sizes.md;
  const variants = {
    solid: {
      background: "var(--grad-brand)",
      color: "#fff",
      border: "1px solid transparent"
    },
    ghost: {
      background: "transparent",
      color: "var(--text-body)",
      border: "1px solid transparent"
    },
    outline: {
      background: "var(--surface-card)",
      color: "var(--text-heading)",
      border: "1px solid var(--border)"
    }
  };
  const v = variants[variant] || variants.ghost;
  return /*#__PURE__*/React.createElement("button", _extends({
    type: "button",
    "aria-label": label,
    disabled: disabled,
    onClick: onClick,
    style: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      width: dim,
      height: dim,
      borderRadius: "var(--radius-md)",
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.45 : 1,
      transition: "background var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out)",
      ...v,
      ...style
    },
    onMouseEnter: e => {
      if (!disabled && variant !== "solid") e.currentTarget.style.background = "var(--surface-card-hi)";
    },
    onMouseLeave: e => {
      if (variant !== "solid") e.currentTarget.style.background = variant === "outline" ? "var(--surface-card)" : "transparent";
    },
    onMouseDown: e => {
      if (!disabled) e.currentTarget.style.transform = "scale(0.92)";
    },
    onMouseUp: e => {
      e.currentTarget.style.transform = "scale(1)";
    }
  }, rest), children);
}
Object.assign(__ds_scope, { IconButton });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/IconButton.jsx", error: String((e && e.message) || e) }); }

// components/forms/Input.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const {
  useState
} = React;
function Input({
  label,
  hint,
  error,
  leftIcon,
  rightIcon,
  size = "md",
  id,
  style,
  disabled = false,
  ...rest
}) {
  const [focus, setFocus] = useState(false);
  const heights = {
    sm: "var(--control-sm)",
    md: "var(--control-md)",
    lg: "var(--control-lg)"
  };
  const inputId = id || (label ? "in-" + label.replace(/\s+/g, "-").toLowerCase() : undefined);
  const borderColor = error ? "var(--danger)" : focus ? "var(--brand)" : "var(--border)";
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      fontFamily: "var(--font-body)",
      ...style
    }
  }, label && /*#__PURE__*/React.createElement("label", {
    htmlFor: inputId,
    style: {
      fontSize: "var(--fs-body-sm)",
      fontWeight: 600,
      color: "var(--text-heading)"
    }
  }, label), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      height: heights[size],
      padding: "0 14px",
      background: "var(--surface-inset)",
      borderRadius: "var(--radius-md)",
      border: "1px solid " + borderColor,
      boxShadow: focus ? "0 0 0 3px var(--focus-ring)" : "none",
      transition: "border-color var(--dur-fast) var(--ease-out), box-shadow var(--dur-fast) var(--ease-out)",
      opacity: disabled ? 0.5 : 1
    }
  }, leftIcon && /*#__PURE__*/React.createElement("span", {
    style: {
      color: "var(--text-muted)",
      display: "flex"
    }
  }, leftIcon), /*#__PURE__*/React.createElement("input", _extends({
    id: inputId,
    disabled: disabled,
    onFocus: () => setFocus(true),
    onBlur: () => setFocus(false),
    style: {
      flex: 1,
      minWidth: 0,
      background: "transparent",
      border: "none",
      outline: "none",
      color: "var(--text-heading)",
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-body-sm)"
    }
  }, rest)), rightIcon && /*#__PURE__*/React.createElement("span", {
    style: {
      color: "var(--text-muted)",
      display: "flex"
    }
  }, rightIcon)), (hint || error) && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--fs-caption)",
      color: error ? "var(--danger)" : "var(--text-muted)"
    }
  }, error || hint));
}
Object.assign(__ds_scope, { Input });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Input.jsx", error: String((e && e.message) || e) }); }

// components/forms/Radio.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function Radio({
  label,
  name,
  value,
  checked,
  defaultChecked,
  onChange,
  disabled = false,
  id,
  style,
  ...rest
}) {
  const rid = id || (value ? "rd-" + String(value).replace(/\s+/g, "-").toLowerCase() : undefined);
  const isOn = checked ?? defaultChecked;
  return /*#__PURE__*/React.createElement("label", {
    htmlFor: rid,
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: "10px",
      cursor: disabled ? "not-allowed" : "pointer",
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-body-sm)",
      color: "var(--text-body)",
      opacity: disabled ? 0.5 : 1,
      ...style
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      position: "relative",
      width: 20,
      height: 20,
      flexShrink: 0
    }
  }, /*#__PURE__*/React.createElement("input", _extends({
    id: rid,
    type: "radio",
    name: name,
    value: value,
    checked: checked,
    defaultChecked: defaultChecked,
    onChange: onChange,
    disabled: disabled,
    style: {
      position: "absolute",
      opacity: 0,
      width: 20,
      height: 20,
      margin: 0,
      cursor: "inherit"
    }
  }, rest)), /*#__PURE__*/React.createElement("span", {
    style: {
      position: "absolute",
      inset: 0,
      borderRadius: "50%",
      border: "1.5px solid " + (isOn ? "var(--brand)" : "var(--border-strong)"),
      background: "var(--surface-inset)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transition: "all var(--dur-fast) var(--ease-out)"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 10,
      height: 10,
      borderRadius: "50%",
      background: "var(--grad-brand)",
      transform: isOn ? "scale(1)" : "scale(0)",
      transition: "transform var(--dur-fast) var(--ease-spring)"
    }
  }))), label);
}
Object.assign(__ds_scope, { Radio });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Radio.jsx", error: String((e && e.message) || e) }); }

// components/forms/Select.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const {
  useState
} = React;
function Select({
  label,
  hint,
  options = [],
  size = "md",
  id,
  style,
  disabled = false,
  ...rest
}) {
  const [focus, setFocus] = useState(false);
  const heights = {
    sm: "var(--control-sm)",
    md: "var(--control-md)",
    lg: "var(--control-lg)"
  };
  const selId = id || (label ? "sel-" + label.replace(/\s+/g, "-").toLowerCase() : undefined);
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      fontFamily: "var(--font-body)",
      ...style
    }
  }, label && /*#__PURE__*/React.createElement("label", {
    htmlFor: selId,
    style: {
      fontSize: "var(--fs-body-sm)",
      fontWeight: 600,
      color: "var(--text-heading)"
    }
  }, label), /*#__PURE__*/React.createElement("div", {
    style: {
      position: "relative",
      opacity: disabled ? 0.5 : 1
    }
  }, /*#__PURE__*/React.createElement("select", _extends({
    id: selId,
    disabled: disabled,
    onFocus: () => setFocus(true),
    onBlur: () => setFocus(false),
    style: {
      width: "100%",
      height: heights[size],
      padding: "0 40px 0 14px",
      background: "var(--surface-inset)",
      borderRadius: "var(--radius-md)",
      border: "1px solid " + (focus ? "var(--brand)" : "var(--border)"),
      boxShadow: focus ? "0 0 0 3px var(--focus-ring)" : "none",
      color: "var(--text-heading)",
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-body-sm)",
      appearance: "none",
      outline: "none",
      cursor: "pointer",
      transition: "border-color var(--dur-fast) var(--ease-out), box-shadow var(--dur-fast) var(--ease-out)"
    }
  }, rest), options.map(o => {
    const val = typeof o === "string" ? o : o.value;
    const lbl = typeof o === "string" ? o : o.label;
    return /*#__PURE__*/React.createElement("option", {
      key: val,
      value: val
    }, lbl);
  })), /*#__PURE__*/React.createElement("span", {
    style: {
      position: "absolute",
      right: "14px",
      top: "50%",
      transform: "translateY(-50%)",
      pointerEvents: "none",
      color: "var(--text-muted)",
      fontSize: "12px"
    }
  }, "\u25BE")), hint && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: "var(--fs-caption)",
      color: "var(--text-muted)"
    }
  }, hint));
}
Object.assign(__ds_scope, { Select });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Select.jsx", error: String((e && e.message) || e) }); }

// components/forms/Switch.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const {
  useState
} = React;
function Switch({
  label,
  checked,
  defaultChecked = false,
  onChange,
  disabled = false,
  id,
  style,
  ...rest
}) {
  const [internal, setInternal] = useState(defaultChecked);
  const isOn = checked ?? internal;
  const sid = id || (label ? "sw-" + label.replace(/\s+/g, "-").toLowerCase() : undefined);
  const toggle = e => {
    if (disabled) return;
    if (checked === undefined) setInternal(!internal);
    onChange && onChange(!isOn, e);
  };
  return /*#__PURE__*/React.createElement("label", {
    htmlFor: sid,
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: "12px",
      cursor: disabled ? "not-allowed" : "pointer",
      fontFamily: "var(--font-body)",
      fontSize: "var(--fs-body-sm)",
      color: "var(--text-body)",
      opacity: disabled ? 0.5 : 1,
      ...style
    }
  }, /*#__PURE__*/React.createElement("button", _extends({
    id: sid,
    type: "button",
    role: "switch",
    "aria-checked": isOn,
    onClick: toggle,
    disabled: disabled,
    style: {
      position: "relative",
      width: 44,
      height: 26,
      borderRadius: "var(--radius-pill)",
      border: "none",
      background: isOn ? "var(--grad-accent)" : "var(--surface-card-hi)",
      cursor: "inherit",
      padding: 0,
      transition: "background var(--dur-base) var(--ease-out)",
      boxShadow: "inset 0 0 0 1px var(--border)"
    }
  }, rest), /*#__PURE__*/React.createElement("span", {
    style: {
      position: "absolute",
      top: 3,
      left: 3,
      width: 20,
      height: 20,
      borderRadius: "50%",
      background: "#fff",
      transform: isOn ? "translateX(18px)" : "translateX(0)",
      transition: "transform var(--dur-base) var(--ease-spring)",
      boxShadow: "var(--shadow-sm)"
    }
  })), label);
}
Object.assign(__ds_scope, { Switch });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/forms/Switch.jsx", error: String((e && e.message) || e) }); }

// components/navigation/Tabs.jsx
try { (() => {
const {
  useState
} = React;
function Tabs({
  tabs = [],
  value,
  defaultValue,
  onChange,
  style
}) {
  const [internal, setInternal] = useState(defaultValue ?? (tabs[0] && tabs[0].value));
  const active = value ?? internal;
  const select = v => {
    if (value === undefined) setInternal(v);
    onChange && onChange(v);
  };
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: "4px",
      padding: "4px",
      background: "var(--surface-inset)",
      borderRadius: "var(--radius-md)",
      border: "1px solid var(--border-subtle)",
      ...style
    }
  }, tabs.map(t => {
    const on = t.value === active;
    return /*#__PURE__*/React.createElement("button", {
      key: t.value,
      type: "button",
      onClick: () => select(t.value),
      style: {
        flex: "1 1 auto",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
        padding: "8px 16px",
        border: "none",
        borderRadius: "var(--radius-sm)",
        cursor: "pointer",
        fontFamily: "var(--font-body)",
        fontSize: "var(--fs-body-sm)",
        fontWeight: 600,
        background: on ? "var(--surface-card-hi)" : "transparent",
        color: on ? "var(--text-heading)" : "var(--text-muted)",
        boxShadow: on ? "var(--shadow-xs)" : "none",
        transition: "all var(--dur-fast) var(--ease-out)",
        whiteSpace: "nowrap"
      }
    }, t.icon, t.label, t.count != null && /*#__PURE__*/React.createElement("span", {
      style: {
        fontFamily: "var(--font-mono)",
        fontSize: 11,
        color: on ? "var(--brand)" : "var(--text-muted)"
      }
    }, t.count));
  }));
}
Object.assign(__ds_scope, { Tabs });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/navigation/Tabs.jsx", error: String((e && e.message) || e) }); }

// ui_kits/learner-app/parts.jsx
try { (() => {
// Certflix learner-app UI kit — shared light-theme primitives + layout chrome.

function Logo({
  size = 20
}) {
  return /*#__PURE__*/React.createElement("span", {
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 9
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: size * 1.8,
      height: size * 1.8,
      borderRadius: size * 0.48,
      background: "var(--grad-brand)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "var(--font-display)",
      fontWeight: 700,
      fontSize: size,
      color: "#fff"
    }
  }, "C"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-display)",
      fontSize: size,
      fontWeight: 700,
      letterSpacing: "-0.03em",
      color: "var(--text-heading)"
    }
  }, "Cert", /*#__PURE__*/React.createElement("span", {
    style: {
      color: "var(--brand)"
    }
  }, "flix")));
}
function Btn({
  children,
  variant = "primary",
  size = "md",
  block,
  onClick,
  style
}) {
  const sz = {
    sm: {
      h: 34,
      p: "0 14px",
      f: 13
    },
    md: {
      h: 42,
      p: "0 20px",
      f: 14
    },
    lg: {
      h: 52,
      p: "0 28px",
      f: 16
    }
  }[size];
  const v = {
    primary: {
      background: "var(--grad-brand)",
      color: "#fff",
      border: "1px solid transparent",
      boxShadow: "0 4px 14px rgba(245,37,74,0.25)"
    },
    accent: {
      background: "var(--grad-accent)",
      color: "#04150E",
      border: "1px solid transparent"
    },
    secondary: {
      background: "var(--surface-card)",
      color: "var(--text-heading)",
      border: "1px solid var(--border)"
    },
    ghost: {
      background: "transparent",
      color: "var(--text-body)",
      border: "1px solid transparent"
    }
  }[variant];
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    style: {
      display: block ? "flex" : "inline-flex",
      width: block ? "100%" : "auto",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      height: sz.h,
      padding: sz.p,
      fontFamily: "var(--font-body)",
      fontSize: sz.f,
      fontWeight: 600,
      borderRadius: "var(--radius-md)",
      cursor: "pointer",
      transition: "transform var(--dur-fast), filter var(--dur-fast)",
      ...v,
      ...style
    },
    onMouseDown: e => e.currentTarget.style.transform = "scale(0.97)",
    onMouseUp: e => e.currentTarget.style.transform = "scale(1)",
    onMouseEnter: e => e.currentTarget.style.filter = "brightness(1.05)",
    onMouseLeave: e => {
      e.currentTarget.style.filter = "none";
      e.currentTarget.style.transform = "scale(1)";
    }
  }, children);
}
function Badge({
  children,
  tone = "neutral",
  dot
}) {
  const t = {
    neutral: ["var(--surface-inset)", "var(--text-body)"],
    brand: ["var(--brand-subtle)", "var(--brand)"],
    success: ["var(--accent-subtle)", "var(--green-500)"],
    warning: ["var(--warning-subtle)", "var(--amber-400)"],
    info: ["var(--info-subtle)", "var(--info)"]
  }[tone];
  return /*#__PURE__*/React.createElement("span", {
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      padding: "3px 10px",
      borderRadius: 999,
      background: t[0],
      color: t[1],
      fontSize: 12.5,
      fontWeight: 600
    }
  }, dot && /*#__PURE__*/React.createElement("span", {
    style: {
      width: 6,
      height: 6,
      borderRadius: "50%",
      background: "currentColor"
    }
  }), children);
}
function CloudTile({
  provider,
  size = 36
}) {
  const m = {
    gcp: ["var(--gcp)", "GCP"],
    aws: ["var(--aws)", "AWS"],
    azure: ["var(--azure)", "AZ"]
  }[provider];
  return /*#__PURE__*/React.createElement("span", {
    style: {
      width: size,
      height: size,
      borderRadius: "var(--radius-sm)",
      background: m[0],
      color: "#fff",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "var(--font-display)",
      fontWeight: 700,
      fontSize: size * 0.34,
      flexShrink: 0
    }
  }, m[1]);
}
function Bar({
  value,
  tone = "brand"
}) {
  const f = {
    brand: "var(--grad-brand)",
    accent: "var(--grad-accent)"
  }[tone];
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: 8,
      background: "var(--surface-inset)",
      borderRadius: 999,
      overflow: "hidden"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: value + "%",
      height: "100%",
      background: f,
      borderRadius: 999,
      transition: "width var(--dur-slow) var(--ease-out)"
    }
  }));
}
function Ring({
  value,
  size = 96,
  stroke = 9,
  tone = "brand",
  label,
  sub
}) {
  const r = (size - stroke) / 2,
    c = 2 * Math.PI * r,
    off = c - value / 100 * c;
  const s = {
    brand: ["#FF5A70", "#F5254A"],
    accent: ["#2FE3A6", "#0BB77C"]
  }[tone];
  const id = "r" + tone + size;
  return /*#__PURE__*/React.createElement("div", {
    style: {
      position: "relative",
      width: size,
      height: size
    }
  }, /*#__PURE__*/React.createElement("svg", {
    width: size,
    height: size,
    style: {
      transform: "rotate(-90deg)"
    }
  }, /*#__PURE__*/React.createElement("defs", null, /*#__PURE__*/React.createElement("linearGradient", {
    id: id,
    x1: "0",
    y1: "0",
    x2: "1",
    y2: "1"
  }, /*#__PURE__*/React.createElement("stop", {
    offset: "0%",
    stopColor: s[0]
  }), /*#__PURE__*/React.createElement("stop", {
    offset: "100%",
    stopColor: s[1]
  }))), /*#__PURE__*/React.createElement("circle", {
    cx: size / 2,
    cy: size / 2,
    r: r,
    fill: "none",
    stroke: "var(--surface-inset)",
    strokeWidth: stroke
  }), /*#__PURE__*/React.createElement("circle", {
    cx: size / 2,
    cy: size / 2,
    r: r,
    fill: "none",
    stroke: "url(#" + id + ")",
    strokeWidth: stroke,
    strokeLinecap: "round",
    strokeDasharray: c,
    strokeDashoffset: off,
    style: {
      transition: "stroke-dashoffset var(--dur-slow)"
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-display)",
      fontWeight: 700,
      fontSize: size * 0.25,
      color: "var(--text-heading)"
    }
  }, label ?? value + "%"), sub && /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 10,
      color: "var(--text-muted)"
    }
  }, sub)));
}
function Avatar({
  name,
  size = 36,
  ring
}) {
  const init = name.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
  return /*#__PURE__*/React.createElement("span", {
    style: {
      width: size,
      height: size,
      borderRadius: "50%",
      background: "var(--grad-brand)",
      color: "#fff",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "var(--font-display)",
      fontWeight: 600,
      fontSize: size * 0.36,
      border: ring ? "2px solid var(--brand)" : "none",
      flexShrink: 0
    }
  }, init);
}
function Sidebar({
  active,
  onNav
}) {
  const items = [["home", "Dashboard", "dashboard"], ["library", "My courses", "courses"], ["compass", "Catalog", "catalog"], ["award", "Certifications", "certs"], ["bar-chart-3", "Progress", "progress"]];
  return /*#__PURE__*/React.createElement("aside", {
    style: {
      width: 232,
      flexShrink: 0,
      background: "var(--surface-card)",
      borderRight: "1px solid var(--border)",
      padding: "22px 16px",
      display: "flex",
      flexDirection: "column",
      height: "100%",
      boxSizing: "border-box"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      padding: "0 8px 22px"
    }
  }, /*#__PURE__*/React.createElement(Logo, null)), /*#__PURE__*/React.createElement("nav", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 4
    }
  }, items.map(([ic, label, key]) => /*#__PURE__*/React.createElement("button", {
    key: key,
    onClick: () => onNav && onNav(key),
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "10px 12px",
      borderRadius: "var(--radius-md)",
      border: "none",
      cursor: "pointer",
      textAlign: "left",
      fontFamily: "var(--font-body)",
      fontSize: 14,
      fontWeight: 600,
      background: active === key ? "var(--brand-subtle)" : "transparent",
      color: active === key ? "var(--brand)" : "var(--text-body)"
    }
  }, /*#__PURE__*/React.createElement("i", {
    "data-lucide": ic,
    style: {
      width: 18,
      height: 18
    }
  }), label))), /*#__PURE__*/React.createElement("div", {
    style: {
      marginTop: "auto",
      background: "var(--surface-inset)",
      borderRadius: "var(--radius-lg)",
      padding: 16
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: "var(--font-display)",
      fontWeight: 700,
      fontSize: 14,
      color: "var(--text-heading)"
    }
  }, "Free plan"), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12.5,
      color: "var(--text-muted)",
      margin: "4px 0 12px",
      lineHeight: 1.5
    }
  }, "Unlock all 60+ certs and unlimited practice."), /*#__PURE__*/React.createElement(Btn, {
    variant: "primary",
    size: "sm",
    block: true
  }, "Upgrade to Pro")));
}
function Topbar({
  title,
  sub
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: 68,
      flexShrink: 0,
      borderBottom: "1px solid var(--border)",
      background: "var(--surface-raised)",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "0 28px"
    }
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: "var(--font-display)",
      fontSize: 19,
      fontWeight: 700,
      color: "var(--text-heading)",
      letterSpacing: "-0.01em"
    }
  }, title), sub && /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--text-muted)"
    }
  }, sub)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 16
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "7px 14px",
      background: "var(--surface-card)",
      border: "1px solid var(--border)",
      borderRadius: 999
    }
  }, /*#__PURE__*/React.createElement("i", {
    "data-lucide": "flame",
    style: {
      width: 16,
      height: 16,
      color: "var(--amber-400)"
    }
  }), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 13,
      fontWeight: 600,
      color: "var(--text-heading)"
    }
  }, "14-day streak")), /*#__PURE__*/React.createElement("i", {
    "data-lucide": "bell",
    style: {
      width: 20,
      height: 20,
      color: "var(--text-muted)"
    }
  }), /*#__PURE__*/React.createElement(Avatar, {
    name: "Amara Okafor",
    ring: true
  })));
}
Object.assign(window, {
  Logo,
  Btn,
  Badge,
  CloudTile,
  Bar,
  Ring,
  Avatar,
  Sidebar,
  Topbar
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/learner-app/parts.jsx", error: String((e && e.message) || e) }); }

// ui_kits/marketing/parts.jsx
try { (() => {
// Certflix marketing UI kit — shared lightweight primitives styled with design tokens.
// Mirrors the real component library (Button, Badge, CertCard, CloudBadge…) for a
// self-contained, cosmetic recreation of the marketing site.

const cx = (...a) => a.filter(Boolean).join(" ");
function Wordmark({
  size = 22,
  light
}) {
  return /*#__PURE__*/React.createElement("span", {
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: size * 1.9,
      height: size * 1.9,
      borderRadius: size * 0.5,
      background: "var(--grad-brand)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "var(--font-display)",
      fontWeight: 700,
      fontSize: size * 1.05,
      color: "#fff",
      boxShadow: "var(--glow-brand)"
    }
  }, "C"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "var(--font-display)",
      fontSize: size,
      fontWeight: 700,
      letterSpacing: "-0.03em",
      color: light ? "#0B0B12" : "var(--text-heading)"
    }
  }, "Cert", /*#__PURE__*/React.createElement("span", {
    style: {
      color: "var(--brand)"
    }
  }, "flix")));
}
function Button({
  children,
  variant = "primary",
  size = "md",
  block,
  onClick,
  style
}) {
  const sizes = {
    sm: {
      h: 34,
      p: "0 14px",
      f: 14
    },
    md: {
      h: 44,
      p: "0 22px",
      f: 14
    },
    lg: {
      h: 54,
      p: "0 30px",
      f: 16
    }
  }[size];
  const variants = {
    primary: {
      background: "var(--grad-brand)",
      color: "#fff",
      border: "1px solid transparent",
      boxShadow: "var(--glow-brand)"
    },
    accent: {
      background: "var(--grad-accent)",
      color: "#04150E",
      border: "1px solid transparent",
      boxShadow: "var(--glow-accent)"
    },
    secondary: {
      background: "var(--surface-card-hi)",
      color: "var(--text-heading)",
      border: "1px solid var(--border)"
    },
    ghost: {
      background: "transparent",
      color: "var(--text-heading)",
      border: "1px solid transparent"
    },
    outline: {
      background: "transparent",
      color: "var(--text-heading)",
      border: "1px solid var(--border-strong)"
    }
  }[variant];
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    style: {
      display: block ? "flex" : "inline-flex",
      width: block ? "100%" : "auto",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      height: sizes.h,
      padding: sizes.p,
      fontFamily: "var(--font-body)",
      fontSize: sizes.f,
      fontWeight: 600,
      borderRadius: "var(--radius-md)",
      cursor: "pointer",
      transition: "transform var(--dur-fast) var(--ease-out), filter var(--dur-fast)",
      whiteSpace: "nowrap",
      ...variants,
      ...style
    },
    onMouseDown: e => e.currentTarget.style.transform = "scale(0.97)",
    onMouseUp: e => e.currentTarget.style.transform = "scale(1)",
    onMouseEnter: e => e.currentTarget.style.filter = "brightness(1.08)",
    onMouseLeave: e => {
      e.currentTarget.style.filter = "none";
      e.currentTarget.style.transform = "scale(1)";
    }
  }, children);
}
function Eyebrow({
  children,
  color = "var(--brand)"
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: "var(--font-body)",
      fontSize: 12,
      fontWeight: 700,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color
    }
  }, children);
}
function Badge({
  children,
  tone = "neutral",
  dot
}) {
  const tones = {
    neutral: ["var(--surface-card-hi)", "var(--text-body)"],
    brand: ["var(--brand-subtle)", "var(--brand)"],
    success: ["var(--accent-subtle)", "var(--accent)"],
    info: ["var(--info-subtle)", "var(--info)"]
  }[tone];
  return /*#__PURE__*/React.createElement("span", {
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      padding: "4px 11px",
      borderRadius: 999,
      background: tones[0],
      color: tones[1],
      fontSize: 13,
      fontWeight: 600
    }
  }, dot && /*#__PURE__*/React.createElement("span", {
    style: {
      width: 6,
      height: 6,
      borderRadius: "50%",
      background: "currentColor"
    }
  }), children);
}
function CloudTile({
  provider,
  size = 36
}) {
  const map = {
    gcp: ["var(--gcp)", "GCP"],
    aws: ["var(--aws)", "AWS"],
    azure: ["var(--azure)", "AZ"]
  }[provider];
  return /*#__PURE__*/React.createElement("span", {
    style: {
      width: size,
      height: size,
      borderRadius: "var(--radius-sm)",
      background: map[0],
      color: "#fff",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "var(--font-display)",
      fontWeight: 700,
      fontSize: size * 0.34
    }
  }, map[1]);
}
function ProgressBar({
  value,
  tone = "brand",
  size = "sm"
}) {
  const h = size === "sm" ? 6 : 10;
  const fill = {
    brand: "var(--grad-brand)",
    accent: "var(--grad-accent)"
  }[tone];
  return /*#__PURE__*/React.createElement("div", {
    style: {
      height: h,
      background: "var(--surface-inset)",
      borderRadius: 999,
      overflow: "hidden",
      boxShadow: "inset 0 0 0 1px var(--border-subtle)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: value + "%",
      height: "100%",
      background: fill,
      borderRadius: 999
    }
  }));
}
function CertCard({
  title,
  provider,
  level,
  modules,
  hours,
  rating,
  style,
  onClick
}) {
  const [hover, setHover] = React.useState(false);
  return /*#__PURE__*/React.createElement("div", {
    onClick: onClick,
    onMouseEnter: () => setHover(true),
    onMouseLeave: () => setHover(false),
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 16,
      background: "var(--surface-card)",
      border: "1px solid " + (hover ? "var(--border-strong)" : "var(--border-subtle)"),
      borderRadius: "var(--radius-lg)",
      padding: 20,
      cursor: "pointer",
      transform: hover ? "translateY(-3px)" : "none",
      boxShadow: hover ? "var(--shadow-lg)" : "var(--shadow-sm)",
      transition: "all var(--dur-base) var(--ease-out)",
      ...style
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start"
    }
  }, /*#__PURE__*/React.createElement(CloudTile, {
    provider: provider,
    size: 44
  }), /*#__PURE__*/React.createElement(Badge, {
    tone: "info"
  }, rating, " \u2605")), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(Eyebrow, {
    color: "var(--text-muted)"
  }, level), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: "var(--font-display)",
      fontSize: 19,
      fontWeight: 700,
      color: "var(--text-heading)",
      letterSpacing: "-0.01em",
      marginTop: 6,
      lineHeight: 1.2
    }
  }, title)), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 16,
      fontSize: 13,
      color: "var(--text-muted)",
      marginTop: "auto"
    }
  }, /*#__PURE__*/React.createElement("span", null, modules, " modules"), /*#__PURE__*/React.createElement("span", null, hours, "h")));
}
Object.assign(window, {
  Wordmark,
  Button,
  Eyebrow,
  Badge,
  CloudTile,
  ProgressBar,
  CertCard,
  cx
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/marketing/parts.jsx", error: String((e && e.message) || e) }); }

__ds_ns.CertCard = __ds_scope.CertCard;

__ds_ns.CloudBadge = __ds_scope.CloudBadge;

__ds_ns.ExamTimer = __ds_scope.ExamTimer;

__ds_ns.ProgressRing = __ds_scope.ProgressRing;

__ds_ns.Avatar = __ds_scope.Avatar;

__ds_ns.Badge = __ds_scope.Badge;

__ds_ns.Card = __ds_scope.Card;

__ds_ns.StatCard = __ds_scope.StatCard;

__ds_ns.Tag = __ds_scope.Tag;

__ds_ns.Dialog = __ds_scope.Dialog;

__ds_ns.ProgressBar = __ds_scope.ProgressBar;

__ds_ns.Tooltip = __ds_scope.Tooltip;

__ds_ns.Button = __ds_scope.Button;

__ds_ns.Checkbox = __ds_scope.Checkbox;

__ds_ns.IconButton = __ds_scope.IconButton;

__ds_ns.Input = __ds_scope.Input;

__ds_ns.Radio = __ds_scope.Radio;

__ds_ns.Select = __ds_scope.Select;

__ds_ns.Switch = __ds_scope.Switch;

__ds_ns.Tabs = __ds_scope.Tabs;

})();

