import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { a as CartesianGrid, i as Area, l as require_react, n as YAxis, o as Tooltip, r as XAxis, s as ResponsiveContainer, t as AreaChart } from "./charts-vendor-m2t8yCsf.js";
import { C as RotateCcw, F as LoaderCircle, G as FileSearch, H as Gauge, J as Eye, L as KeyRound, M as Mail, N as LogOut, O as Palette, Q as Database, S as Save, W as FileText, Z as Download, _ as SlidersHorizontal, a as Users, at as CircleX, b as Search, c as UserCog, dt as ChartColumn, f as Trash2, gt as Activity, h as Sparkles, ht as ArrowLeft, i as Wallet, it as ClipboardList, j as Menu, k as Package, l as UserCheck, lt as Check, m as SquareCheckBig, n as X, nt as Clock, ot as CircleCheck, p as Square, pt as BellRing, s as UserPlus, st as CircleAlert, t as Zap, u as Upload, v as ShieldCheck, w as RefreshCw, y as Settings2, z as Image } from "./icons-vendor-EgiusJyg.js";
import { a as downloadAuthenticatedFile, c as formatNaira, i as apiRequest, n as DEFAULT_SITE_THEME, o as fetchAuthenticatedFileBlob, p as showToast, r as applySiteTheme, s as formatDateTime, t as BrandMark } from "./index-CWEZwnad.js";
import { f as formatNinModPrice, h as StatusText, n as ALL_NIN_MOD_OPTIONS, p as NotificationBellMenu } from "./ninModification-B_yD0Q3E.js";
import { t as require_jsx_runtime } from "./react-vendor-BiK9FxCO.js";
// src/components/Megadata4uAdminPanel.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var EMPTY_PRICING = {
	dataGlobalMarkupKobo: 0,
	dataGlobalPercent: 0,
	airtimePercent: 0,
	cableGlobalFeeKobo: 0,
	electricityFeeKobo: 0,
	examGlobalMarkupKobo: 0,
	dataPlanOverrides: {},
	cablePlanOverrides: {},
	examPriceOverrides: {},
	updatedAt: null
};
function formatNairaFromKobo(kobo) {
	const num = Number(kobo) / 100;
	if (!Number.isFinite(num)) return "—";
	return `₦${num.toLocaleString("en-NG", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	})}`;
}
function formatProviderNaira(amount) {
	const num = Number(amount ?? 0);
	if (!Number.isFinite(num)) return "—";
	return `₦${num.toLocaleString("en-NG", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	})}`;
}
function koboToInput(kobo) {
	return (Math.round(kobo) / 100).toString();
}
function parseNairaToKobo(raw) {
	const cleaned = raw.trim().replace(/,/g, "");
	if (!cleaned) return null;
	const num = Number(cleaned);
	if (!Number.isFinite(num) || num < 1) return null;
	return Math.round(num * 100);
}
function providerKoboOf(plan) {
	if (typeof plan.priceKobo === "number" && plan.priceKobo > 0) return plan.priceKobo;
	const n = Number(plan.plan_amount ?? 0);
	return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
var Megadata4uAdminPanel = () => {
	const [status, setStatus] = import_react.useState(null);
	const [account, setAccount] = import_react.useState(null);
	const [catalog, setCatalog] = import_react.useState(null);
	const [networkFilter, setNetworkFilter] = import_react.useState("MTN");
	const [showAllPlans, setShowAllPlans] = import_react.useState(false);
	const [historyType, setHistoryType] = import_react.useState("topup");
	const [history, setHistory] = import_react.useState(null);
	const [loading, setLoading] = import_react.useState(false);
	const [savingPricing, setSavingPricing] = import_react.useState(false);
	const [historyLoading, setHistoryLoading] = import_react.useState(false);
	const [error, setError] = import_react.useState("");
	const [historyError, setHistoryError] = import_react.useState("");
	const [checkedAt, setCheckedAt] = import_react.useState("");
	const [pricingDraft, setPricingDraft] = import_react.useState(EMPTY_PRICING);
	const [dataMarkupNaira, setDataMarkupNaira] = import_react.useState("0");
	const [dataPercentInput, setDataPercentInput] = import_react.useState("0");
	const [airtimePercentInput, setAirtimePercentInput] = import_react.useState("0");
	const [cableFeeNaira, setCableFeeNaira] = import_react.useState("0");
	const [electricityFeeNaira, setElectricityFeeNaira] = import_react.useState("0");
	const [examMarkupNaira, setExamMarkupNaira] = import_react.useState("0");
	const [dirtyPricing, setDirtyPricing] = import_react.useState(false);
	const [alertEnabled, setAlertEnabled] = import_react.useState(true);
	const [alertThresholdNaira, setAlertThresholdNaira] = import_react.useState("5000");
	const [alertEmail, setAlertEmail] = import_react.useState("");
	const [alertCooldownMinutes, setAlertCooldownMinutes] = import_react.useState("60");
	const [alertLastSentAt, setAlertLastSentAt] = import_react.useState(null);
	const [alertLastBalance, setAlertLastBalance] = import_react.useState(null);
	const [mailStatus, setMailStatus] = import_react.useState(null);
	const [savingAlert, setSavingAlert] = import_react.useState(false);
	const [testingAlert, setTestingAlert] = import_react.useState(false);
	const hydratePricing = import_react.useCallback((cfg) => {
		setPricingDraft(cfg);
		setDataMarkupNaira(koboToInput(cfg.dataGlobalMarkupKobo));
		setDataPercentInput(String(cfg.dataGlobalPercent));
		setAirtimePercentInput(String(cfg.airtimePercent));
		setCableFeeNaira(koboToInput(cfg.cableGlobalFeeKobo));
		setElectricityFeeNaira(koboToInput(cfg.electricityFeeKobo));
		setExamMarkupNaira(koboToInput(cfg.examGlobalMarkupKobo));
		setDirtyPricing(false);
	}, []);
	const loadStatusAndCatalog = import_react.useCallback(async (forceRefresh = false) => {
		setLoading(true);
		setError("");
		try {
			const [statusRes, pricingRes, alertRes] = await Promise.all([
				apiRequest("/api/admin/megadata4u/status"),
				apiRequest("/api/admin/megadata4u/pricing").catch(() => null),
				apiRequest("/api/admin/megadata4u/low-balance-alert").catch(() => null)
			]);
			setStatus(statusRes);
			if (pricingRes?.pricing) hydratePricing(pricingRes.pricing);
			if (alertRes?.config) {
				setAlertEnabled(alertRes.config.enabled);
				setAlertThresholdNaira(String(alertRes.config.thresholdNaira));
				setAlertEmail(alertRes.config.alertEmail);
				setAlertCooldownMinutes(String(alertRes.config.cooldownMinutes));
				setAlertLastSentAt(alertRes.config.lastAlertSentAt);
				setAlertLastBalance(alertRes.config.lastAlertBalanceNaira);
			}
			if (alertRes?.mail) setMailStatus(alertRes.mail);
			if (statusRes.configured) {
				const catRes = await apiRequest(`/api/admin/megadata4u/catalog${forceRefresh ? "?refresh=1" : ""}`);
				setCatalog(catRes);
				if (catRes.account) setAccount(catRes.account);
				if (catRes.pricing && !pricingRes?.pricing) hydratePricing(catRes.pricing);
				setCheckedAt((/* @__PURE__ */ new Date()).toLocaleString());
			} else {
				setCatalog(null);
				setAccount(null);
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Unable to connect to Virtual Purchases service.";
			setError(msg);
			showToast({
				kind: "error",
				text: msg
			});
		} finally {
			setLoading(false);
		}
	}, [hydratePricing]);
	const loadHistory = import_react.useCallback(async (type) => {
		setHistoryLoading(true);
		setHistoryError("");
		try {
			const res = await apiRequest(`/api/admin/megadata4u/history?type=${encodeURIComponent(type)}`);
			setHistory(res);
		} catch (err) {
			setHistoryError(err instanceof Error ? err.message : "Unable to load history.");
			setHistory(null);
		} finally {
			setHistoryLoading(false);
		}
	}, []);
	import_react.useEffect(() => {
		loadStatusAndCatalog(false);
	}, [loadStatusAndCatalog]);
	import_react.useEffect(() => {
		if (status?.configured) loadHistory(historyType);
	}, [
		historyType,
		loadHistory,
		status?.configured
	]);
	const handleSavePricing = async (overrideDraft) => {
		const base = overrideDraft ?? pricingDraft;
		const payload = {
			dataGlobalMarkupKobo: Math.max(0, Math.round((Number(dataMarkupNaira) || 0) * 100)),
			dataGlobalPercent: Math.min(100, Math.max(-20, Number(dataPercentInput) || 0)),
			airtimePercent: Math.min(50, Math.max(-15, Number(airtimePercentInput) || 0)),
			cableGlobalFeeKobo: Math.max(0, Math.round((Number(cableFeeNaira) || 0) * 100)),
			electricityFeeKobo: Math.max(0, Math.round((Number(electricityFeeNaira) || 0) * 100)),
			examGlobalMarkupKobo: Math.max(0, Math.round((Number(examMarkupNaira) || 0) * 100)),
			dataPlanOverrides: base.dataPlanOverrides,
			cablePlanOverrides: base.cablePlanOverrides,
			examPriceOverrides: base.examPriceOverrides
		};
		setSavingPricing(true);
		try {
			const res = await apiRequest("/api/admin/megadata4u/pricing", {
				method: "PUT",
				body: JSON.stringify(payload)
			});
			hydratePricing(res.pricing);
			showToast({
				kind: "success",
				title: "Pricing Saved",
				text: res.message || "Virtual Purchases prices updated for all customers."
			});
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to save pricing."
			});
		} finally {
			setSavingPricing(false);
		}
	};
	const handleSaveAlertSettings = async () => {
		setSavingAlert(true);
		try {
			const res = await apiRequest("/api/admin/megadata4u/low-balance-alert", {
				method: "PUT",
				body: JSON.stringify({
					enabled: alertEnabled,
					thresholdNaira: Math.max(0, Number(alertThresholdNaira) || 0),
					alertEmail: alertEmail.trim(),
					cooldownMinutes: Math.max(5, Math.min(1440, Math.round(Number(alertCooldownMinutes) || 60)))
				})
			});
			setAlertEnabled(res.config.enabled);
			setAlertThresholdNaira(String(res.config.thresholdNaira));
			setAlertEmail(res.config.alertEmail);
			setAlertCooldownMinutes(String(res.config.cooldownMinutes));
			setMailStatus(res.mail);
			showToast({
				kind: "success",
				title: "Alert Settings Saved",
				text: res.message || "Low provider balance warning settings updated."
			});
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to save alert settings."
			});
		} finally {
			setSavingAlert(false);
		}
	};
	const handleSendTestAlert = async () => {
		setTestingAlert(true);
		try {
			const res = await apiRequest("/api/admin/megadata4u/low-balance-alert/test", {
				method: "POST",
				body: JSON.stringify({ alertEmail: alertEmail.trim() })
			});
			setMailStatus(res.mail);
			showToast({
				kind: res.delivered ? "success" : "warning",
				title: res.delivered ? "Test Alert Sent" : "Bell Alert Created",
				text: res.message
			});
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not send test alert."
			});
		} finally {
			setTestingAlert(false);
		}
	};
	const setItemOverride = (bucket, key, rawNaira) => {
		setDirtyPricing(true);
		setPricingDraft((prev) => {
			const nextBucket = { ...prev[bucket] };
			const kobo = parseNairaToKobo(rawNaira);
			if (kobo === null) delete nextBucket[key];
			else nextBucket[key] = kobo;
			return {
				...prev,
				[bucket]: nextBucket
			};
		});
	};
	const clearItemOverride = (bucket, key) => {
		setDirtyPricing(true);
		setPricingDraft((prev) => {
			const nextBucket = { ...prev[bucket] };
			delete nextBucket[key];
			return {
				...prev,
				[bucket]: nextBucket
			};
		});
	};
	const dataGlobalMarkupKobo = Math.max(0, Math.round((Number(dataMarkupNaira) || 0) * 100));
	const dataGlobalPercent = Math.min(100, Math.max(-20, Number(dataPercentInput) || 0));
	const cableGlobalFeeKobo = Math.max(0, Math.round((Number(cableFeeNaira) || 0) * 100));
	const examGlobalMarkupKobo = Math.max(0, Math.round((Number(examMarkupNaira) || 0) * 100));
	const previewDataPrice = (network, planId, providerKobo) => {
		const key = `${network}:${planId}`;
		const override = pricingDraft.dataPlanOverrides[key];
		if (typeof override === "number" && override > 0) return {
			kobo: override,
			custom: true
		};
		return {
			kobo: Math.max(100, Math.round(providerKobo * (1 + dataGlobalPercent / 100)) + dataGlobalMarkupKobo),
			custom: false
		};
	};
	const previewCablePrice = (cable, planId, providerKobo) => {
		const key = `${cable.toUpperCase() === "STARTIMES" ? "STARTIME" : cable.toUpperCase()}:${planId}`;
		const override = pricingDraft.cablePlanOverrides[key] ?? pricingDraft.cablePlanOverrides[`${cable.toUpperCase()}:${planId}`];
		if (typeof override === "number" && override > 0) return {
			kobo: override,
			custom: true
		};
		return {
			kobo: Math.max(100, providerKobo + cableGlobalFeeKobo),
			custom: false
		};
	};
	const previewExamPrice = (examName, providerKobo) => {
		const key = examName.toUpperCase();
		const override = pricingDraft.examPriceOverrides[key];
		if (typeof override === "number" && override > 0) return {
			kobo: override,
			custom: true
		};
		return {
			kobo: Math.max(100, providerKobo + examGlobalMarkupKobo),
			custom: false
		};
	};
	const activeDataPlans = catalog?.dataPlans?.[networkFilter] || [];
	const visibleDataPlans = showAllPlans ? activeDataPlans : activeDataPlans.slice(0, 25);
	const totalDataPlans = (catalog?.dataPlans.MTN.length || 0) + (catalog?.dataPlans.AIRTEL.length || 0) + (catalog?.dataPlans.GLO.length || 0) + (catalog?.dataPlans["9MOBILE"].length || 0);
	const examEntries = Object.entries(catalog?.examPrices || {});
	const cableEntries = [
		...(catalog?.cablePlans.GOTV || []).map((c) => ({
			...c,
			_bucket: "GOTV"
		})),
		...(catalog?.cablePlans.DSTV || []).map((c) => ({
			...c,
			_bucket: "DSTV"
		})),
		...(catalog?.cablePlans.STARTIMES || []).map((c) => ({
			...c,
			_bucket: "STARTIME"
		}))
	];
	const overrideTotal = Object.keys(pricingDraft.dataPlanOverrides).length + Object.keys(pricingDraft.cablePlanOverrides).length + Object.keys(pricingDraft.examPriceOverrides).length;
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-6",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "rounded-2xl bg-[#083D1F] p-5 text-white sm:p-7",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-start justify-between gap-4",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-xs uppercase tracking-[0.18em] text-emerald-200",
							children: "Catalog & pricing control"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
							className: "mt-2 text-2xl font-bold",
							children: "Virtual Purchases"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-2 max-w-2xl text-sm text-emerald-100/85",
							children: "Set global markups, discounts, service fees, or custom selling prices for any data plan, airtime recharge, cable TV package, electricity bill, or exam PIN."
						})
					] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: () => void handleSavePricing(),
							disabled: savingPricing,
							className: "inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-[#062D17] hover:bg-emerald-400 disabled:opacity-60",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(Save, { className: "h-4 w-4" }), savingPricing ? "Saving…" : dirtyPricing ? "Save Changes" : "Save Pricing"]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: () => void loadStatusAndCatalog(true),
							disabled: loading,
							className: "inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#083D1F] hover:bg-emerald-50 disabled:opacity-60",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(RefreshCw, { className: `h-4 w-4 ${loading ? "animate-spin" : ""}` }), " Refresh"]
						})]
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-emerald-100/90",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
						className: "inline-flex items-center gap-1.5",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, { className: "h-3.5 w-3.5" }), " Server-enforced customer pricing"]
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
						className: "inline-flex items-center gap-1.5",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "h-3.5 w-3.5" }),
							" ",
							overrideTotal,
							" custom item price override(s)"
						]
					})]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl border border-slate-200 bg-white p-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center gap-2 text-xs text-slate-500",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(Activity, { className: "h-4 w-4" }), " Connection"]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-3 text-lg font-semibold text-slate-900",
								children: loading ? "Checking…" : account ? "Connected live" : status?.configured ? "Token loaded" : "Not configured"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-1 text-xs text-slate-500",
								children: checkedAt ? `Checked ${checkedAt}` : status?.keyLast4 ? `Token ••••${status.keyLast4}` : "Add API token in Secrets"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl border border-slate-200 bg-white p-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center gap-2 text-xs text-slate-500",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(Wallet, { className: "h-4 w-4" }), " Provider wallet"]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-3 font-mono text-lg font-semibold text-slate-900 tabular-nums",
								children: account ? formatProviderNaira(account.accountBalance) : "—"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-1 text-xs text-slate-500",
								children: account ? `Bonus: ${formatProviderNaira(account.bonusBalance)}` : "Wholesale float balance"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl border border-slate-200 bg-white p-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center gap-2 text-xs text-slate-500",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(KeyRound, { className: "h-4 w-4" }), " Account tier"]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-3 text-lg font-semibold text-slate-900",
								children: account?.userType || "—"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-1 truncate text-xs text-slate-500",
								children: account?.username || account?.email || "Waiting for live check"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl border border-slate-200 bg-white p-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center gap-2 text-xs text-slate-500",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(Database, { className: "h-4 w-4" }), " Live catalog"]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-3 text-lg font-semibold text-slate-900",
								children: catalog ? `${totalDataPlans} plans` : "—"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-1 text-xs text-slate-500",
								children: catalog ? `${cableEntries.length} cable · ${examEntries.length} exam PINs` : "MTN, Airtel, Glo, 9mobile"
							})
						]
					})
				]
			}),
			error && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				role: "alert",
				className: "flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleAlert, { className: "mt-0.5 h-4 w-4 shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: error })]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "rounded-2xl border border-amber-200 bg-amber-50/50 p-5 space-y-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-start justify-between gap-3",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h3", {
							className: "font-display text-base font-bold text-[#083D1F] flex items-center gap-2",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(BellRing, { className: "h-4 w-4 text-amber-700" }), "Low Provider Balance Email Alert"]
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-1 text-xs text-slate-600",
							children: "Automatically notify your email and admin bell whenever provider float drops below your warning amount. Front-end customers never see your provider balance."
						})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
							className: "inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "checkbox",
								checked: alertEnabled,
								onChange: (e) => setAlertEnabled(e.target.checked),
								className: "h-4 w-4 rounded accent-[#0D5C2F]"
							}), alertEnabled ? "Alerts Enabled" : "Alerts Paused"]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "grid grid-cols-1 gap-4 sm:grid-cols-3",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
								className: "space-y-1.5 text-xs",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-semibold text-slate-700",
										children: "Warning amount (₦)"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "number",
										min: "0",
										step: "100",
										placeholder: "5000",
										value: alertThresholdNaira,
										onChange: (e) => setAlertThresholdNaira(e.target.value),
										className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[11px] text-slate-500",
										children: "Default: ₦5,000 warning threshold"
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
								className: "space-y-1.5 text-xs sm:col-span-1",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-semibold text-slate-700",
										children: "Recipient email address"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "email",
										placeholder: "you@example.com",
										value: alertEmail,
										onChange: (e) => setAlertEmail(e.target.value),
										className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[11px] text-slate-500",
										children: "Receives private low-balance warnings"
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
								className: "space-y-1.5 text-xs",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-semibold text-slate-700",
										children: "Repeat cooldown (minutes)"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "number",
										min: "5",
										max: "1440",
										step: "5",
										value: alertCooldownMinutes,
										onChange: (e) => setAlertCooldownMinutes(e.target.value),
										className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[11px] text-slate-500",
										children: "Avoids repeated emails in short bursts"
									})
								]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center justify-between gap-3 pt-1",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "text-[11px] text-slate-600 space-y-0.5",
							children: [mailStatus && /* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: [
								"Email delivery:",
								" ",
								/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
									className: mailStatus.configured ? "text-emerald-700" : "text-amber-800",
									children: mailStatus.configured ? `Connected (${mailStatus.provider.toUpperCase()})` : "Bell only (SMTP/Resend not configured yet)"
								})
							] }), alertLastSentAt && /* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: [
								"Last alert sent: ",
								new Date(alertLastSentAt).toLocaleString(),
								alertLastBalance !== null ? ` (at ${formatProviderNaira(alertLastBalance)})` : ""
							] })]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: () => void handleSendTestAlert(),
								disabled: testingAlert || !alertEmail.trim(),
								className: "inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(Mail, { className: "h-3.5 w-3.5" }), testingAlert ? "Sending…" : "Send Test Alert"]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: () => void handleSaveAlertSettings(),
								disabled: savingAlert,
								className: "inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#083D1F] disabled:opacity-60",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(Save, { className: "h-3.5 w-3.5" }), savingAlert ? "Saving…" : "Save Alert Settings"]
							})]
						})]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "rounded-2xl border border-slate-200 bg-white p-5 space-y-4",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-start justify-between gap-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h3", {
						className: "font-display text-base font-bold text-[#083D1F] flex items-center gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(SlidersHorizontal, { className: "h-4 w-4 text-[#0D5C2F]" }), "Global Markups, Discounts & Service Fees"]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "mt-1 text-xs text-slate-500",
						children: "Applies to every item that does not have an individual custom selling price below."
					})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: () => void handleSavePricing(),
						disabled: savingPricing,
						className: "inline-flex items-center gap-2 rounded-lg bg-[#0D5C2F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#083D1F] disabled:opacity-60",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(Save, { className: "h-3.5 w-3.5" }), "Save All Prices"]
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
							className: "space-y-1.5 text-xs",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "font-semibold text-slate-700",
									children: "Data flat markup (₦)"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "number",
									min: "0",
									step: "1",
									value: dataMarkupNaira,
									onChange: (e) => {
										setDataMarkupNaira(e.target.value);
										setDirtyPricing(true);
									},
									className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "block text-[11px] text-slate-400",
									children: "Added to every data plan price"
								})
							]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
							className: "space-y-1.5 text-xs",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "font-semibold text-slate-700",
									children: "Data % adjustment"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "number",
									min: "-20",
									max: "100",
									step: "0.5",
									value: dataPercentInput,
									onChange: (e) => {
										setDataPercentInput(e.target.value);
										setDirtyPricing(true);
									},
									className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "block text-[11px] text-slate-400",
									children: "Use negative for discount, positive for profit %"
								})
							]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
							className: "space-y-1.5 text-xs",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "font-semibold text-slate-700",
									children: "Airtime % adjustment"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "number",
									min: "-15",
									max: "50",
									step: "0.5",
									value: airtimePercentInput,
									onChange: (e) => {
										setAirtimePercentInput(e.target.value);
										setDirtyPricing(true);
									},
									className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "block text-[11px] text-slate-400",
									children: "e.g. -2 gives 2% discount · 0 = face value"
								})
							]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
							className: "space-y-1.5 text-xs",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "font-semibold text-slate-700",
									children: "Cable TV service fee (₦)"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "number",
									min: "0",
									step: "1",
									value: cableFeeNaira,
									onChange: (e) => {
										setCableFeeNaira(e.target.value);
										setDirtyPricing(true);
									},
									className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "block text-[11px] text-slate-400",
									children: "Added to every GOtv, DStv & Startimes package"
								})
							]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
							className: "space-y-1.5 text-xs",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "font-semibold text-slate-700",
									children: "Electricity service fee (₦)"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "number",
									min: "0",
									step: "1",
									value: electricityFeeNaira,
									onChange: (e) => {
										setElectricityFeeNaira(e.target.value);
										setDirtyPricing(true);
									},
									className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "block text-[11px] text-slate-400",
									children: "Added per prepaid/postpaid bill payment"
								})
							]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
							className: "space-y-1.5 text-xs",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "font-semibold text-slate-700",
									children: "Exam PIN markup (₦ per PIN)"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "number",
									min: "0",
									step: "1",
									value: examMarkupNaira,
									onChange: (e) => {
										setExamMarkupNaira(e.target.value);
										setDirtyPricing(true);
									},
									className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "block text-[11px] text-slate-400",
									children: "Added to WAEC, NECO & NABTEB PINs"
								})
							]
						})
					]
				})]
			}),
			catalog && /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "rounded-xl border border-slate-200 bg-white p-5",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center justify-between gap-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
						className: "font-semibold text-[#083D1F]",
						children: "Data Plan Prices"
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "mt-1 text-xs text-slate-500",
						children: [
							"Leave custom price blank to use the global markup, or enter any exact ₦ selling price (",
							totalDataPlans,
							" plans)."
						]
					})] }), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "flex flex-wrap gap-1.5",
						children: [
							"MTN",
							"AIRTEL",
							"GLO",
							"9MOBILE"
						].map((net) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: () => {
								setNetworkFilter(net);
								setShowAllPlans(false);
							},
							className: `rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${networkFilter === net ? "bg-[#083D1F] text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`,
							children: [
								net,
								" (",
								catalog.dataPlans[net].length,
								")"
							]
						}, net))
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "mt-4 overflow-x-auto",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("table", {
						className: "w-full min-w-[680px] text-left text-xs",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
							className: "border-b text-slate-500",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 pr-3",
									children: "ID"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 pr-3",
									children: "Bundle"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 pr-3",
									children: "Validity"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 pr-3 text-right",
									children: "Provider Cost"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 pr-3 text-right",
									children: "Customer Price"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 pr-3 text-right",
									children: "Profit"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2 text-right",
									children: "Custom Price (₦)"
								})
							]
						}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", { children: visibleDataPlans.map((p) => {
							const idNum = Number(p.id ?? p.dataplan_id ?? 0);
							const key = `${networkFilter}:${idNum}`;
							const costKobo = providerKoboOf(p);
							const preview = previewDataPrice(networkFilter, idNum, costKobo);
							const profitKobo = preview.kobo - costKobo;
							const overrideVal = pricingDraft.dataPlanOverrides[key];
							return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
								className: "border-b last:border-0 hover:bg-slate-50/70",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 pr-3 font-mono text-slate-500",
										children: idNum
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
										className: "py-2 pr-3",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "font-medium text-slate-900",
											children: String(p.plan || "—")
										}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "ml-1.5 text-[11px] text-slate-500",
											children: String(p.plan_type || "")
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 pr-3 text-slate-600",
										children: String(p.month_validate || "—")
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 pr-3 text-right font-mono text-slate-600 tabular-nums",
										children: formatNairaFromKobo(costKobo)
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 pr-3 text-right font-mono font-semibold text-[#083D1F] tabular-nums",
										children: formatNairaFromKobo(preview.kobo)
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
										className: `py-2 pr-3 text-right font-mono font-semibold tabular-nums ${profitKobo >= 0 ? "text-emerald-700" : "text-red-600"}`,
										children: [profitKobo >= 0 ? "+" : "", formatNairaFromKobo(profitKobo)]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 text-right",
										children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "inline-flex items-center gap-1.5",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "number",
												min: "1",
												step: "1",
												placeholder: koboToInput(preview.kobo),
												value: overrideVal !== void 0 ? koboToInput(overrideVal) : "",
												onChange: (e) => setItemOverride("dataPlanOverrides", key, e.target.value),
												className: `w-24 rounded-lg border px-2 py-1 text-right font-mono text-xs focus:border-[#0D5C2F] focus:outline-none ${preview.custom ? "border-[#0D5C2F] bg-[#EEF6F1] font-semibold" : "border-slate-300"}`
											}), preview.custom && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												title: "Reset to default markup",
												onClick: () => clearItemOverride("dataPlanOverrides", key),
												className: "rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700",
												children: /* @__PURE__ */ import_jsx_runtime.jsx(RotateCcw, { className: "h-3.5 w-3.5" })
											})]
										})
									})
								]
							}, key);
						}) })]
					}), activeDataPlans.length > 25 && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => setShowAllPlans((v) => !v),
						className: "mt-3 text-xs font-semibold text-[#0D5C2F] hover:underline",
						children: showAllPlans ? "Show fewer plans" : `Show all ${activeDataPlans.length} ${networkFilter} plans`
					})]
				})]
			}),
			catalog && (examEntries.length > 0 || cableEntries.length > 0) && /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "grid grid-cols-1 gap-4 lg:grid-cols-2",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-xl border border-slate-200 bg-white p-5",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "font-semibold text-[#083D1F]",
							children: "Exam PIN Prices"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-0.5 text-xs text-slate-500",
							children: "Edit selling price per WAEC, NECO, or NABTEB PIN."
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "mt-3 divide-y divide-slate-100",
							children: examEntries.map(([name, info]) => {
								const costKobo = typeof info?.priceKobo === "number" && info.priceKobo > 0 ? info.priceKobo : Math.round(Number(info?.amount ?? 0) * 100);
								const preview = previewExamPrice(name, costKobo);
								const overrideVal = pricingDraft.examPriceOverrides[name.toUpperCase()];
								return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center justify-between gap-3 py-3 text-sm",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "font-semibold text-slate-900",
										children: name
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "text-[11px] text-slate-500",
										children: [
											"Cost ",
											formatNairaFromKobo(costKobo),
											" · Selling ",
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-semibold text-[#083D1F]",
												children: formatNairaFromKobo(preview.kobo)
											})
										]
									})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "inline-flex items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "text-xs text-slate-400",
												children: "₦"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "number",
												min: "1",
												step: "1",
												placeholder: koboToInput(preview.kobo),
												value: overrideVal !== void 0 ? koboToInput(overrideVal) : "",
												onChange: (e) => setItemOverride("examPriceOverrides", name.toUpperCase(), e.target.value),
												className: `w-28 rounded-lg border px-2.5 py-1.5 text-right font-mono text-xs focus:border-[#0D5C2F] focus:outline-none ${preview.custom ? "border-[#0D5C2F] bg-[#EEF6F1] font-semibold" : "border-slate-300"}`
											}),
											preview.custom && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												title: "Reset to default markup",
												onClick: () => clearItemOverride("examPriceOverrides", name.toUpperCase()),
												className: "rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700",
												children: /* @__PURE__ */ import_jsx_runtime.jsx(RotateCcw, { className: "h-3.5 w-3.5" })
											})
										]
									})]
								}, name);
							})
						})
					]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-xl border border-slate-200 bg-white p-5",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "font-semibold text-[#083D1F]",
							children: "Cable TV Package Prices"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-0.5 text-xs text-slate-500",
							children: "Override any GOtv, DStv, or Startimes package price."
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "mt-3 max-h-80 space-y-2 overflow-y-auto pr-1",
							children: cableEntries.map((c) => {
								const idNum = Number(c.id ?? c.cableplan_id ?? 0);
								const key = `${c._bucket}:${idNum}`;
								const costKobo = providerKoboOf(c);
								const preview = previewCablePrice(c._bucket, idNum, costKobo);
								const overrideVal = pricingDraft.cablePlanOverrides[key];
								return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "min-w-0 flex-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "truncate font-semibold text-slate-900",
											children: String(c.package || "Package")
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "text-slate-500",
											children: [
												String(c.cable || c._bucket),
												" · Cost ",
												formatNairaFromKobo(costKobo),
												" · Sell ",
												formatNairaFromKobo(preview.kobo)
											]
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "inline-flex items-center gap-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "text-slate-400",
												children: "₦"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "number",
												min: "1",
												step: "1",
												placeholder: koboToInput(preview.kobo),
												value: overrideVal !== void 0 ? koboToInput(overrideVal) : "",
												onChange: (e) => setItemOverride("cablePlanOverrides", key, e.target.value),
												className: `w-24 rounded-lg border bg-white px-2 py-1 text-right font-mono text-xs focus:border-[#0D5C2F] focus:outline-none ${preview.custom ? "border-[#0D5C2F] bg-[#EEF6F1] font-semibold" : "border-slate-300"}`
											}),
											preview.custom && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												title: "Reset to default fee",
												onClick: () => clearItemOverride("cablePlanOverrides", key),
												className: "rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700",
												children: /* @__PURE__ */ import_jsx_runtime.jsx(RotateCcw, { className: "h-3.5 w-3.5" })
											})
										]
									})]
								}, key);
							})
						})
					]
				})]
			}),
			status?.configured && /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
				className: "rounded-xl border border-slate-200 bg-white p-5",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center justify-between gap-3",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "font-semibold text-[#083D1F]",
							children: "Virtual Purchases History"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-1 text-xs text-slate-500",
							children: "Latest provider orders (separate from the SmartVarfy customer wallet ledger)."
						})] }), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "flex flex-wrap gap-1.5",
							children: [
								{
									id: "topup",
									label: "Airtime"
								},
								{
									id: "data",
									label: "Data"
								},
								{
									id: "cablesub",
									label: "Cable"
								},
								{
									id: "billpayment",
									label: "Electricity"
								},
								{
									id: "epin",
									label: "Exam PINs"
								}
							].map((item) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => setHistoryType(item.id),
								className: `rounded-lg px-3 py-1.5 text-xs font-semibold ${historyType === item.id ? "bg-[#083D1F] text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`,
								children: item.label
							}, item.id))
						})]
					}),
					historyLoading && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "mt-4 text-xs text-slate-500",
						children: [
							"Loading ",
							historyType,
							" history…"
						]
					}),
					historyError && /* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900",
						children: historyError
					}),
					!historyLoading && !historyError && history && history.transactions.length === 0 && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "mt-4 text-xs text-slate-500",
						children: [
							"No ",
							historyType,
							" transactions recorded yet."
						]
					}),
					!historyLoading && !historyError && history && history.transactions.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "mt-4 overflow-x-auto",
						children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
							className: "w-full min-w-[540px] text-left text-xs",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
								className: "border-b text-slate-500",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-2 pr-3",
										children: "Ref"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-2 pr-3",
										children: "Details"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-2 pr-3",
										children: "Status"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-2 text-right",
										children: "Amount"
									})
								]
							}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", { children: history.transactions.slice(0, 20).map((row, idx) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
								className: "border-b last:border-0",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 pr-3 font-mono text-slate-600",
										children: String(row["ident"] ?? row["id"] ?? "—")
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 pr-3 text-slate-800",
										children: String(row["plan_name"] ?? row["plan_network"] ?? row["network_name"] ?? row["disco_name"] ?? row["exam_name"] ?? row["package"] ?? historyType)
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 pr-3 font-medium text-slate-700",
										children: String(row["Status"] ?? row["status"] ?? "—")
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2 text-right font-mono font-semibold text-[#083D1F]",
										children: formatProviderNaira(row["paid_amount"] ?? row["plan_amount"] ?? row["amount"])
									})
								]
							}, String(row["id"] ?? row["ident"] ?? idx))) })]
						})
					})
				]
			})
		]
	});
};
// src/components/SiteOptimizerPanel.tsx
var PRESETS = {
	quality: {
		label: "High Quality",
		colors: 256,
		quality: 88,
		note: "Best visual fidelity with lighter metadata"
	},
	balanced: {
		label: "Balanced",
		colors: 128,
		quality: 82,
		note: "Recommended crispness with ~65–72% savings"
	},
	maximum: {
		label: "Smallest Size",
		colors: 64,
		quality: 72,
		note: "Aggressive reduction for fastest mobile load"
	}
};
function formatBytes$1(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	const kb = bytes / 1024;
	if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
	return `${(kb / 1024).toFixed(2)} MB`;
}
function pctSaved(before, saved) {
	if (before <= 0 || saved <= 0) return "0%";
	return `${Math.round(saved / before * 100)}%`;
}
var SiteOptimizerPanel = () => {
	const [report, setReport] = import_react.useState(null);
	const [loading, setLoading] = import_react.useState(true);
	const [error, setError] = import_react.useState(null);
	const [feedback, setFeedbackState] = import_react.useState(null);
	const setFeedback = import_react.useCallback((next) => {
		setFeedbackState(next);
		if (next) showToast({
			kind: next.kind,
			text: next.text
		});
	}, []);
	const [scope, setScope] = import_react.useState("all");
	const [preset, setPreset] = import_react.useState("balanced");
	const [runningAll, setRunningAll] = import_react.useState(false);
	const [runningFile, setRunningFile] = import_react.useState(null);
	const [cacheBust, setCacheBust] = import_react.useState(Date.now());
	const [recentResults, setRecentResults] = import_react.useState({});
	const loadReport = import_react.useCallback(async () => {
		setLoading(true);
		setError(null);
		try {
			const data = await apiRequest("/api/admin/optimizer/report");
			setReport(data);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not load asset report.");
		} finally {
			setLoading(false);
		}
	}, []);
	import_react.useEffect(() => {
		loadReport();
	}, [loadReport]);
	const handleOptimizeAll = async () => {
		const cfg = PRESETS[preset];
		setRunningAll(true);
		setFeedback(null);
		try {
			const data = await apiRequest("/api/admin/optimizer/optimize", {
				method: "POST",
				body: JSON.stringify({
					scope,
					colors: cfg.colors,
					quality: cfg.quality
				})
			});
			const map = {};
			for (const r of data.results) map[`${r.folder}/${r.name}`] = r;
			setRecentResults((prev) => ({
				...prev,
				...map
			}));
			setReport(data.report);
			setCacheBust(Date.now());
			if (data.summary.savedBytes > 0) setFeedback({
				kind: "success",
				text: `Optimized ${data.summary.optimizedCount} of ${data.summary.processed} image(s) — saved ${formatBytes$1(data.summary.savedBytes)} (${pctSaved(data.summary.beforeBytes, data.summary.savedBytes)} smaller).`
			});
			else setFeedback({
				kind: "info",
				text: `Checked ${data.summary.processed} image(s). All images are already at their smallest size for this preset.`
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Image optimization failed."
			});
		} finally {
			setRunningAll(false);
		}
	};
	const handleOptimizeOne = async (img) => {
		const cfg = PRESETS[preset];
		const key = `${img.folder}/${img.name}`;
		setRunningFile(key);
		setFeedback(null);
		try {
			const data = await apiRequest("/api/admin/optimizer/optimize", {
				method: "POST",
				body: JSON.stringify({
					scope: img.folder,
					colors: cfg.colors,
					quality: cfg.quality,
					target: {
						folder: img.folder,
						name: img.name
					}
				})
			});
			const result = data.results[0];
			if (result) {
				setRecentResults((prev) => ({
					...prev,
					[key]: result
				}));
				if (result.status === "optimized") setFeedback({
					kind: "success",
					text: `${img.name}: ${formatBytes$1(result.beforeBytes)} → ${formatBytes$1(result.afterBytes)} (${pctSaved(result.beforeBytes, result.savedBytes)} smaller).`
				});
				else if (result.status === "already_optimal") setFeedback({
					kind: "info",
					text: `${img.name} is already optimal for the ${cfg.label} preset.`
				});
				else setFeedback({
					kind: "error",
					text: `${img.name} could not be compressed: ${result.error || "Unknown error."}`
				});
			}
			setReport(data.report);
			setCacheBust(Date.now());
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Failed to optimize image."
			});
		} finally {
			setRunningFile(null);
		}
	};
	const visibleImages = (report?.images || []).filter((img) => scope === "all" || img.folder === scope);
	const largestChunkBytes = Math.max(1, ...report?.bundle.chunks.map((c) => c.bytes) || [1]);
	const busy = runningAll || Boolean(runningFile);
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-6",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-start justify-between gap-4",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h2", {
					className: "font-display text-xl font-bold text-[#083D1F] flex items-center gap-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(Gauge, { className: "h-5 w-5 text-[#0D5C2F]" }), "Site Speed & Image Optimizer"]
				}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "mt-1 text-sm text-slate-600",
					children: "Compress portal images in-place without breaking any URLs, and monitor code bundle sizes for faster page loads."
				})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: loadReport,
					disabled: loading || busy,
					className: "inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), "Refresh Scan"]
				})]
			}),
			error && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				role: "alert",
				className: "flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleAlert, { className: "mt-0.5 h-4 w-4 shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: error })]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl bg-[#083D1F] p-5 text-white",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs text-emerald-200",
								children: "Active Portal Images"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-2 font-mono text-2xl font-bold tabular-nums",
								children: report ? formatBytes$1(report.totalImageBytes) : "—"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-1 text-xs text-emerald-200/80",
								children: report ? `${report.totalImageCount} files across 3 folders` : "Scanning…"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl border border-slate-200 bg-white p-5",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs text-slate-500",
								children: "Production JS & CSS"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-2 font-mono text-2xl font-bold text-[#083D1F] tabular-nums",
								children: report ? report.bundle.available ? formatBytes$1(report.bundle.totalBytes) : "No build" : "—"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-1 text-xs text-slate-500",
								children: report?.bundle.available ? `${report.bundle.chunks.length} split chunks (JS ${formatBytes$1(report.bundle.jsBytes)} · CSS ${formatBytes$1(report.bundle.cssBytes)})` : "Run build to measure"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl border border-slate-200 bg-white p-5",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs text-slate-500",
								children: "Excluded Reference Files"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-2 font-mono text-2xl font-bold text-[#083D1F] tabular-nums",
								children: report ? formatBytes$1(report.referenceFolder.bytes) : "—"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-1 text-xs text-slate-500",
								children: report ? `${report.referenceFolder.fileCount} files skipped by PWA cache` : "Checking…"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl border border-slate-200 bg-white p-5",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs text-slate-500",
								children: "Last Run Saved"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-2 font-mono text-2xl font-bold text-[#0D5C2F] tabular-nums",
								children: report?.lastRun ? formatBytes$1(report.lastRun.savedBytes) : "0 B"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-1 text-xs text-slate-500",
								children: report?.lastRun ? `${pctSaved(report.lastRun.beforeBytes, report.lastRun.savedBytes)} · ${formatDateTime(report.lastRun.ranAt)}` : "Not run yet this session"
							})
						]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-2xl border border-slate-200 bg-white p-5 space-y-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center justify-between gap-4",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-1",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
								className: "font-display text-sm font-bold text-[#083D1F]",
								children: "Image Compression Preset"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs text-slate-500",
								children: PRESETS[preset].note
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: handleOptimizeAll,
							disabled: busy || loading || visibleImages.length === 0,
							className: "inline-flex items-center gap-2 rounded-xl bg-[#0D5C2F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#083D1F] disabled:opacity-50 transition-colors",
							children: runningAll ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }), "Optimizing…"] }) : /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
								/* @__PURE__ */ import_jsx_runtime.jsx(Sparkles, { className: "h-4 w-4" }),
								"Optimize ",
								scope === "all" ? "All Images" : `${scope} (${visibleImages.length})`
							] })
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "grid grid-cols-1 sm:grid-cols-3 gap-2.5",
						children: Object.keys(PRESETS).map((key) => {
							const p = PRESETS[key];
							return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								disabled: busy,
								onClick: () => setPreset(key),
								className: `rounded-xl border p-3 text-left transition-colors ${preset === key ? "border-[#0D5C2F] bg-[#EEF6F1] ring-1 ring-[#0D5C2F]/20" : "border-slate-200 bg-slate-50 hover:bg-white"}`,
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-xs font-bold text-[#083D1F]",
									children: p.label
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
									className: "mt-0.5 text-[11px] text-slate-500",
									children: [
										p.colors,
										" colors · ",
										p.quality,
										"% JPEG/WebP"
									]
								})]
							}, key);
						})
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "flex flex-wrap gap-2 pt-2 border-t border-slate-100",
						children: [
							{
								id: "all",
								label: `All (${report?.totalImageCount || 0})`
							},
							{
								id: "services",
								label: `Services (${report?.folderTotals.services.count || 0} · ${formatBytes$1(report?.folderTotals.services.bytes || 0)})`
							},
							{
								id: "slips",
								label: `Slips (${report?.folderTotals.slips.count || 0} · ${formatBytes$1(report?.folderTotals.slips.bytes || 0)})`
							},
							{
								id: "vtu",
								label: `VTU Logos (${report?.folderTotals.vtu.count || 0} · ${formatBytes$1(report?.folderTotals.vtu.bytes || 0)})`
							}
						].map((item) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => setScope(item.id),
							className: `rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${scope === item.id ? "bg-[#083D1F] text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`,
							children: item.label
						}, item.id))
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-2xl border border-slate-200 bg-white overflow-hidden",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center justify-between border-b border-slate-100 px-5 py-3.5",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h3", {
						className: "font-display text-sm font-bold text-[#083D1F] flex items-center gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(Image, { className: "h-4 w-4 text-[#0D5C2F]" }), "Portal Image Assets"]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "text-xs text-slate-500",
						children: "Original files replaced only when smaller"
					})]
				}), loading && !report ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center justify-center gap-2 py-12 text-sm text-slate-500",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }), "Scanning image files…"]
				}) : visibleImages.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "py-10 text-center text-sm text-slate-500",
					children: "No images found in this folder."
				}) : /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
						className: "w-full text-left text-sm",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", {
							className: "bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500",
							children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "px-5 py-3",
									children: "Asset"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "px-4 py-3",
									children: "Folder"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "px-4 py-3",
									children: "Dimensions"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "px-4 py-3",
									children: "Size"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "px-4 py-3",
									children: "Status"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "px-5 py-3 text-right",
									children: "Action"
								})
							] })
						}), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
							className: "divide-y divide-slate-100",
							children: visibleImages.map((img) => {
								const key = `${img.folder}/${img.name}`;
								const recent = recentResults[key];
								const isWorking = runningFile === key;
								return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
									className: "hover:bg-slate-50/70",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "px-5 py-3",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center gap-3",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1",
													children: /* @__PURE__ */ import_jsx_runtime.jsx("img", {
														src: `${img.url}?v=${cacheBust}`,
														alt: img.name,
														className: "h-full w-full object-contain",
														loading: "lazy"
													})
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "font-mono text-xs font-semibold text-[#083D1F]",
													children: img.name
												}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-[11px] text-slate-400",
													children: img.format
												})] })]
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "px-4 py-3 text-xs font-medium capitalize text-slate-600",
											children: img.folder
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "px-4 py-3 font-mono text-xs text-slate-600 tabular-nums",
											children: img.width > 0 ? `${img.width}×${img.height}` : "—"
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "px-4 py-3 font-mono text-xs font-semibold text-[#083D1F] tabular-nums",
											children: formatBytes$1(img.bytes)
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "px-4 py-3 text-xs",
											children: recent?.status === "optimized" ? /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "font-semibold text-emerald-700",
												children: [
													"Saved ",
													formatBytes$1(recent.savedBytes),
													" (",
													pctSaved(recent.beforeBytes, recent.savedBytes),
													")"
												]
											}) : recent?.status === "already_optimal" ? /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "text-slate-500",
												children: "Optimal"
											}) : recent?.status === "failed" ? /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-medium text-red-600",
												children: "Failed"
											}) : img.bytes > 40960 ? /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-medium text-amber-700",
												children: "Can shrink"
											}) : /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "text-slate-500",
												children: "Lightweight"
											})
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "px-5 py-3 text-right",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												disabled: busy,
												onClick: () => handleOptimizeOne(img),
												className: "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#083D1F] hover:border-[#0D5C2F] hover:bg-[#EEF6F1] disabled:opacity-50",
												children: [isWorking ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "h-3.5 w-3.5 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Zap, { className: "h-3.5 w-3.5" }), "Optimize"]
											})
										})
									]
								}, key);
							})
						})]
					})
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "grid grid-cols-1 lg:grid-cols-2 gap-6",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-2xl border border-slate-200 bg-white p-5 space-y-4",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center justify-between gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h3", {
							className: "font-display text-sm font-bold text-[#083D1F] flex items-center gap-2",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(Package, { className: "h-4 w-4 text-[#0D5C2F]" }), "Production Bundle Chunks"]
						}), report?.bundle.available && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
							className: "font-mono text-xs font-semibold text-slate-600 tabular-nums",
							children: [formatBytes$1(report.bundle.totalBytes), " total"]
						})]
					}), !report?.bundle.available ? /* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-xs text-slate-500",
						children: "Build the app to inspect generated JS and CSS chunks."
					}) : /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "space-y-3",
						children: report.bundle.chunks.map((chunk) => {
							const widthPct = Math.max(4, Math.round(chunk.bytes / largestChunkBytes * 100));
							return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-1",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex items-center justify-between gap-2 text-xs",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "truncate font-mono text-slate-700",
										children: chunk.name
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "shrink-0 font-mono font-semibold text-[#083D1F] tabular-nums",
										children: formatBytes$1(chunk.bytes)
									})]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "h-2 w-full overflow-hidden rounded-full bg-slate-100",
									children: /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: `h-full rounded-full ${chunk.kind === "css" ? "bg-sky-500" : chunk.kind === "worker" ? "bg-amber-500" : "bg-[#0D5C2F]"}`,
										style: { width: `${widthPct}%` }
									})
								})]
							}, chunk.name);
						})
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-2xl border border-slate-200 bg-white p-5 space-y-4",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h3", {
						className: "font-display text-sm font-bold text-[#083D1F] flex items-center gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(Zap, { className: "h-4 w-4 text-[#0D5C2F]" }), "Active Speed Optimizations"]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "space-y-3",
						children: (report?.optimizationsEnabled || []).map((item) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "mt-0.5 h-4 w-4 shrink-0 text-[#0D5C2F]" }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs font-bold text-[#083D1F]",
								children: item.label
							}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-0.5 text-[11px] text-slate-600",
								children: item.detail
							})] })]
						}, item.label))
					})]
				})]
			})
		]
	});
};
// src/components/AdminTeamPanel.tsx
var PERMISSION_LABELS = {
	"overview:read": "Overview & Analytics",
	"customers:manage": "Accounts & Messages",
	"verifications:read": "Verifications (View & Approve)",
	"pricing:manage": "Services & Pricing",
	"api_config:manage": "API, Virtual Purchases & Optimizer",
	"finance:manage": "Finance, Wallets & Refunds",
	"audit:read": "Audit & API Logs",
	"admins:manage": "Admins & Permissions"
};
function labelForPermission(code) {
	return PERMISSION_LABELS[code] || code;
}
var InlineNoticeBox = ({ notice }) => {
	if (!notice) return null;
	return /* @__PURE__ */ import_jsx_runtime.jsx("div", {
		role: "status",
		className: `mt-2.5 rounded-lg border px-3 py-2 text-xs font-medium ${notice.kind === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-red-50 border-red-200 text-red-700"}`,
		children: notice.text
	});
};
var PermissionChecklist = ({ allPermissions, rolePresets, selected, allowedToGrant, lockedCodes = [], onChange }) => {
	const grantableCodes = import_react.useMemo(() => allPermissions.map((p) => p.code).filter((c) => allowedToGrant.has(c)), [allPermissions, allowedToGrant]);
	const selectedSet = import_react.useMemo(() => new Set(selected), [selected]);
	const lockedSet = import_react.useMemo(() => new Set(lockedCodes), [lockedCodes]);
	const allSelected = grantableCodes.length > 0 && grantableCodes.every((code) => selectedSet.has(code));
	const handleToggleAll = () => {
		if (allSelected) onChange(grantableCodes.filter((c) => lockedSet.has(c)), void 0);
		else onChange(Array.from(/* @__PURE__ */ new Set([...lockedCodes, ...grantableCodes])), void 0);
	};
	const handleToggleCode = (code) => {
		if (!allowedToGrant.has(code) || lockedSet.has(code)) return;
		if (selectedSet.has(code)) onChange(selected.filter((c) => c !== code), void 0);
		else onChange([...selected, code], void 0);
	};
	const handleApplyPreset = (preset) => {
		const allowed = preset.permissions.filter((c) => allowedToGrant.has(c));
		onChange(Array.from(/* @__PURE__ */ new Set([...lockedCodes, ...allowed])), preset.name);
	};
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center justify-between gap-2",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-1.5",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
					className: "text-xs font-semibold text-[#083D1F]",
					children: "Quick Presets:"
				}), rolePresets.map((preset) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: () => handleApplyPreset(preset),
					className: "px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:border-[#0D5C2F] hover:text-[#083D1F] transition-colors",
					children: preset.name
				}, preset.name))]
			}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex items-center gap-2",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
					className: "text-[11px] font-mono text-slate-500",
					children: [
						selected.length,
						"/",
						allPermissions.length,
						" selected"
					]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: handleToggleAll,
					className: "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#0D5C2F]/30 bg-[#EEF6F1] text-[11px] font-semibold text-[#083D1F] hover:bg-[#DDEEE4] transition-colors",
					children: [allSelected ? /* @__PURE__ */ import_jsx_runtime.jsx(Square, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ import_jsx_runtime.jsx(SquareCheckBig, { className: "w-3.5 h-3.5" }), allSelected ? "Clear All" : "Select All Options"]
				})]
			})]
		}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
			className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5",
			children: allPermissions.map((perm) => {
				const checked = selectedSet.has(perm.code);
				const canGrant = allowedToGrant.has(perm.code);
				const isLocked = lockedSet.has(perm.code);
				return /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
					className: `flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors ${checked ? "border-[#0D5C2F] bg-[#EEF6F1]" : "border-slate-200 bg-white hover:border-slate-300"} ${!canGrant || isLocked ? "opacity-70 cursor-not-allowed" : "cursor-pointer"}`,
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
						type: "checkbox",
						checked,
						disabled: !canGrant || isLocked,
						onChange: () => handleToggleCode(perm.code),
						className: "mt-0.5 accent-[#083D1F]"
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
						className: "min-w-0",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "block text-xs font-semibold text-[#083D1F] leading-tight",
								children: labelForPermission(perm.code)
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "block mt-0.5 text-[11px] text-slate-600 leading-snug",
								children: perm.description
							}),
							isLocked && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "block mt-0.5 text-[10px] font-medium text-emerald-800",
								children: "Required for your own account"
							})
						]
					})]
				}, perm.code);
			})
		})]
	});
};
var AdminTeamPanel = ({ currentUserId, currentUserPermissions }) => {
	const [adminsList, setAdminsList] = import_react.useState([]);
	const [allPermissions, setAllPermissions] = import_react.useState([]);
	const [rolePresets, setRolePresets] = import_react.useState([]);
	const [loading, setLoading] = import_react.useState(true);
	const [loadError, setLoadError] = import_react.useState(null);
	const [mode, setMode] = import_react.useState("promote");
	const [candidateSearch, setCandidateSearch] = import_react.useState("");
	const [candidates, setCandidates] = import_react.useState([]);
	const [selectedCandidateId, setSelectedCandidateId] = import_react.useState("");
	const [createForm, setCreateForm] = import_react.useState({
		fullName: "",
		email: "",
		phone: "",
		password: ""
	});
	const [department, setDepartment] = import_react.useState("Platform Operations");
	const [selectedPreset, setSelectedPreset] = import_react.useState(void 0);
	const [selectedPermissions, setSelectedPermissions] = import_react.useState([]);
	const [submittingAdd, setSubmittingAdd] = import_react.useState(false);
	const [addNotice, setAddNotice] = import_react.useState(null);
	const [editingUserId, setEditingUserId] = import_react.useState(null);
	const [editDepartment, setEditDepartment] = import_react.useState("");
	const [editIsActive, setEditIsActive] = import_react.useState(true);
	const [editPreset, setEditPreset] = import_react.useState(void 0);
	const [editPermissions, setEditPermissions] = import_react.useState([]);
	const [savingEdit, setSavingEdit] = import_react.useState(false);
	const [editNotice, setEditNotice] = import_react.useState(null);
	const [confirmRemoveId, setConfirmRemoveId] = import_react.useState(null);
	const [removingId, setRemovingId] = import_react.useState(null);
	const allowedToGrant = import_react.useMemo(() => new Set(currentUserPermissions), [currentUserPermissions]);
	const loadAdmins = import_react.useCallback(async () => {
		setLoading(true);
		setLoadError(null);
		try {
			const data = await apiRequest("/api/admin/admins");
			setAdminsList(data.admins);
			setAllPermissions(data.permissions);
			setRolePresets(data.rolePresets);
			setSelectedPermissions((prev) => {
				if (prev.length > 0) return prev;
				return data.permissions.map((p) => p.code).filter((code) => code === "overview:read" || code === "verifications:read");
			});
		} catch (err) {
			setLoadError(err instanceof Error ? err.message : "Unable to load administrators.");
		} finally {
			setLoading(false);
		}
	}, []);
	const loadCandidates = import_react.useCallback(async (q) => {
		try {
			const data = await apiRequest(`/api/admin/admins/candidates?q=${encodeURIComponent(q)}`);
			setCandidates(data.candidates);
		} catch {}
	}, []);
	import_react.useEffect(() => {
		loadAdmins();
		loadCandidates("");
	}, [loadAdmins, loadCandidates]);
	const handleAddOrPromote = async (e) => {
		e.preventDefault();
		setAddNotice(null);
		if (selectedPermissions.length === 0) {
			setAddNotice({
				kind: "error",
				text: "Select at least one permission option for this admin."
			});
			return;
		}
		if (mode === "promote" && !selectedCandidateId) {
			setAddNotice({
				kind: "error",
				text: "Choose an existing account to promote to admin."
			});
			return;
		}
		setSubmittingAdd(true);
		try {
			const payload = mode === "promote" ? {
				mode: "promote",
				userId: Number(selectedCandidateId),
				department: department.trim() || "Platform Operations",
				rolePreset: selectedPreset,
				permissions: selectedPermissions
			} : {
				mode: "create",
				fullName: createForm.fullName.trim(),
				email: createForm.email.trim(),
				phone: createForm.phone.trim(),
				password: createForm.password,
				department: department.trim() || "Platform Operations",
				rolePreset: selectedPreset,
				permissions: selectedPermissions
			};
			const res = await apiRequest("/api/admin/admins", {
				method: "POST",
				body: JSON.stringify(payload)
			});
			setAddNotice({
				kind: "success",
				text: res.message
			});
			setSelectedCandidateId("");
			setCreateForm({
				fullName: "",
				email: "",
				phone: "",
				password: ""
			});
			await Promise.all([loadAdmins(), loadCandidates(candidateSearch)]);
		} catch (err) {
			setAddNotice({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to save administrator access."
			});
		} finally {
			setSubmittingAdd(false);
		}
	};
	const openEditor = (member) => {
		setEditingUserId(member.userId);
		setEditDepartment(member.department);
		setEditIsActive(member.isActive);
		setEditPreset(member.roleName === "Custom Role" ? void 0 : member.roleName);
		setEditPermissions([...member.permissions]);
		setEditNotice(null);
		setConfirmRemoveId(null);
	};
	const handleSaveEdit = async (member) => {
		setEditNotice(null);
		if (editPermissions.length === 0) {
			setEditNotice({
				kind: "error",
				text: "Keep at least one permission selected."
			});
			return;
		}
		setSavingEdit(true);
		try {
			const res = await apiRequest(`/api/admin/admins/${member.userId}`, {
				method: "PATCH",
				body: JSON.stringify({
					department: editDepartment.trim() || "Platform Operations",
					isActive: editIsActive,
					rolePreset: editPreset,
					permissions: editPermissions
				})
			});
			setEditNotice({
				kind: "success",
				text: res.message
			});
			await loadAdmins();
		} catch (err) {
			setEditNotice({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to update administrator permissions."
			});
		} finally {
			setSavingEdit(false);
		}
	};
	const handleRemoveAdmin = async (member) => {
		setEditNotice(null);
		setRemovingId(member.userId);
		try {
			const res = await apiRequest(`/api/admin/admins/${member.userId}`, { method: "DELETE" });
			setConfirmRemoveId(null);
			setEditingUserId(null);
			setAddNotice({
				kind: "success",
				text: res.message
			});
			await Promise.all([loadAdmins(), loadCandidates(candidateSearch)]);
		} catch (err) {
			setEditNotice({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to remove admin access."
			});
		} finally {
			setRemovingId(null);
		}
	};
	const activeCount = adminsList.filter((a) => a.isActive).length;
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-6",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "grid grid-cols-1 sm:grid-cols-3 gap-3",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl bg-[#083D1F] text-white p-4",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-xs text-emerald-200",
							children: "Total Administrators"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-1 font-mono text-2xl font-semibold tabular-nums",
							children: adminsList.length
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl bg-white border border-slate-200 p-4",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-xs text-slate-500",
							children: "Active Admins"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums",
							children: activeCount
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl bg-white border border-slate-200 p-4",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-xs text-slate-500",
							children: "Permission Options"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-1 font-mono text-2xl font-semibold text-[#083D1F] tabular-nums",
							children: allPermissions.length
						})]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
				onSubmit: handleAddOrPromote,
				className: "rounded-xl bg-white border border-slate-200 p-5 space-y-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center justify-between gap-3",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h2", {
							className: "font-display text-base font-semibold text-[#083D1F] flex items-center gap-2",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(UserPlus, { className: "w-4 h-4 text-[#0D5C2F]" }), "Add or Promote Administrator"]
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-xs text-slate-500 mt-0.5",
							children: "Choose an existing account or create a new admin, then pick the exact options they can access."
						})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => {
									setMode("promote");
									setAddNotice(null);
								},
								className: `px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${mode === "promote" ? "bg-[#083D1F] text-white" : "text-slate-600 hover:text-[#083D1F]"}`,
								children: "Promote Existing User"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => {
									setMode("create");
									setAddNotice(null);
								},
								className: `px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${mode === "create" ? "bg-[#083D1F] text-white" : "text-slate-600 hover:text-[#083D1F]"}`,
								children: "Create New Admin"
							})]
						})]
					}),
					mode === "promote" ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "grid grid-cols-1 md:grid-cols-3 gap-3",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "md:col-span-2 space-y-1.5",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "block text-xs font-medium text-slate-700",
									children: "Find & Select Account"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex gap-2",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "relative flex-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(Search, { className: "w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											value: candidateSearch,
											onChange: (e) => setCandidateSearch(e.target.value),
											placeholder: "Search user name, email, or phone...",
											className: "w-full rounded-lg border border-slate-300 pl-8 pr-3 py-2 text-xs"
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => void loadCandidates(candidateSearch),
										className: "px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50",
										children: "Search"
									})]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
									value: selectedCandidateId,
									onChange: (e) => setSelectedCandidateId(e.target.value),
									className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("option", {
										value: "",
										children: candidates.length === 0 ? "No customer accounts found" : `Select from ${candidates.length} account(s)...`
									}), candidates.map((c) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", {
										value: c.id,
										children: [
											c.fullName,
											" — ",
											c.email
										]
									}, c.id))]
								})
							]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-1.5",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
								className: "block text-xs font-medium text-slate-700",
								children: "Department / Title"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "text",
								value: department,
								onChange: (e) => setDepartment(e.target.value),
								placeholder: "e.g. Support & Operations",
								className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
							})]
						})]
					}) : /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
								className: "block text-xs font-medium text-slate-700 mb-1",
								children: "Full Name"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "text",
								required: true,
								value: createForm.fullName,
								onChange: (e) => setCreateForm((p) => ({
									...p,
									fullName: e.target.value
								})),
								placeholder: "e.g. Ada Okonkwo",
								className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
							})] }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
								className: "block text-xs font-medium text-slate-700 mb-1",
								children: "Email Address"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "email",
								required: true,
								value: createForm.email,
								onChange: (e) => setCreateForm((p) => ({
									...p,
									email: e.target.value
								})),
								placeholder: "admin@domain.com",
								className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
							})] }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
								className: "block text-xs font-medium text-slate-700 mb-1",
								children: "Phone (optional)"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "tel",
								value: createForm.phone,
								onChange: (e) => setCreateForm((p) => ({
									...p,
									phone: e.target.value
								})),
								placeholder: "08030000000",
								className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
							})] }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
								className: "block text-xs font-medium text-slate-700 mb-1",
								children: "Temporary Password"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "password",
								required: true,
								minLength: 8,
								value: createForm.password,
								onChange: (e) => setCreateForm((p) => ({
									...p,
									password: e.target.value
								})),
								placeholder: "Min 8 characters",
								className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
							})] }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
								className: "block text-xs font-medium text-slate-700 mb-1",
								children: "Department"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "text",
								value: department,
								onChange: (e) => setDepartment(e.target.value),
								placeholder: "Platform Operations",
								className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
							})] })
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "pt-2 border-t border-slate-100",
						children: /* @__PURE__ */ import_jsx_runtime.jsx(PermissionChecklist, {
							allPermissions,
							rolePresets,
							selected: selectedPermissions,
							allowedToGrant,
							onChange: (next, preset) => {
								setSelectedPermissions(next);
								setSelectedPreset(preset);
							}
						})
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "pt-1",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "submit",
							disabled: submittingAdd,
							className: `inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#083D1F] text-white text-xs font-semibold hover:bg-[#0D5C2F] disabled:opacity-60 ${submittingAdd ? "sv-btn-loading" : ""}`,
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(UserCheck, { className: "w-4 h-4" }), mode === "promote" ? "Grant Admin Access" : "Create Admin Account"]
						}), /* @__PURE__ */ import_jsx_runtime.jsx(InlineNoticeBox, { notice: addNotice })]
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-xl bg-white border border-slate-200 overflow-hidden",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h2", {
						className: "font-display text-base font-semibold text-[#083D1F] flex items-center gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, { className: "w-4 h-4 text-[#0D5C2F]" }), "Current Administrators & Permission Audit"]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-xs text-slate-500 mt-0.5",
						children: "Review every admin's access level and click Edit / Audit to change options or pause access."
					})] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => void loadAdmins(),
						className: "px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50",
						children: "Refresh"
					})]
				}), loading ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "p-6 text-xs text-slate-500",
					children: "Loading administrators..."
				}) : loadError ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "p-6 text-xs text-red-700",
					children: loadError
				}) : adminsList.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "p-6 text-xs text-slate-500",
					children: "No administrator accounts found."
				}) : /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "divide-y divide-slate-200",
					children: adminsList.map((member) => {
						const isSelf = member.userId === currentUserId;
						const isEditing = editingUserId === member.userId;
						const hasAll = allPermissions.length > 0 && member.permissions.length === allPermissions.length;
						return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "p-5 space-y-4",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-col sm:flex-row sm:items-center justify-between gap-3",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "min-w-0",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex flex-wrap items-center gap-2",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "font-display text-sm font-semibold text-[#083D1F]",
													children: member.fullName
												}),
												isSelf && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "text-[11px] font-semibold text-emerald-800",
													children: "(You)"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: `text-[11px] font-semibold px-2 py-0.5 rounded-md ${member.isActive ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-amber-50 text-amber-800 border border-amber-200"}`,
													children: member.isActive ? "Active" : "Paused"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "text-[11px] font-mono text-slate-600",
													children: member.roleName
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "text-xs text-slate-600 mt-0.5 break-all",
											children: [
												member.email,
												" · ",
												member.department
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "text-[11px] text-slate-500 mt-1",
											children: [
												"Access:",
												" ",
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "font-medium text-slate-700",
													children: hasAll ? `All ${member.permissions.length} options` : member.permissions.map(labelForPermission).join(", ") || "None"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "text-[11px] text-slate-400 mt-0.5",
											children: [
												"Last login: ",
												member.lastLoginAt ? formatDateTime(member.lastLoginAt) : "Never",
												" · Added:",
												" ",
												formatDateTime(member.createdAt)
											]
										})
									]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "shrink-0",
									children: isEditing ? /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: () => {
											setEditingUserId(null);
											setEditNotice(null);
											setConfirmRemoveId(null);
										},
										className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-3.5 h-3.5" }), "Close"]
									}) : /* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => openEditor(member),
										className: "px-3.5 py-2 rounded-lg bg-[#EEF6F1] border border-[#0D5C2F]/25 text-xs font-semibold text-[#083D1F] hover:bg-[#DDEEE4]",
										children: "Edit / Audit Access"
									})
								})]
							}), isEditing && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl bg-[#F8FAF9] border border-slate-200 p-4 space-y-4",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-medium text-slate-700 mb-1",
											children: "Department / Title"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											value: editDepartment,
											onChange: (e) => setEditDepartment(e.target.value),
											className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
										})] }), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "flex items-end pb-1.5",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: `inline-flex items-center gap-2 text-xs font-medium text-slate-700 ${isSelf ? "opacity-70 cursor-not-allowed" : "cursor-pointer"}`,
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "checkbox",
													checked: editIsActive,
													disabled: isSelf,
													onChange: (e) => setEditIsActive(e.target.checked),
													className: "accent-[#083D1F]"
												}), "Admin access active"]
											})
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx(PermissionChecklist, {
										allPermissions,
										rolePresets,
										selected: editPermissions,
										allowedToGrant,
										lockedCodes: isSelf ? ["admins:manage"] : [],
										onChange: (next, preset) => {
											setEditPermissions(next);
											setEditPreset(preset);
										}
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "pt-1 flex flex-wrap items-center justify-between gap-3",
										children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex flex-wrap items-center gap-2",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													disabled: savingEdit,
													onClick: () => void handleSaveEdit(member),
													className: `px-4 py-2 rounded-lg bg-[#083D1F] text-white text-xs font-semibold hover:bg-[#0D5C2F] disabled:opacity-60 ${savingEdit ? "sv-btn-loading" : ""}`,
													children: "Save Permissions"
												}),
												!isSelf && confirmRemoveId !== member.userId && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
													type: "button",
													onClick: () => setConfirmRemoveId(member.userId),
													className: "inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-white text-xs font-semibold text-red-700 hover:bg-red-50",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx(Trash2, { className: "w-3.5 h-3.5" }), "Remove Admin"]
												}),
												!isSelf && confirmRemoveId === member.userId && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "inline-flex items-center gap-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														disabled: removingId === member.userId,
														onClick: () => void handleRemoveAdmin(member),
														className: `px-3 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-60 ${removingId === member.userId ? "sv-btn-loading" : ""}`,
														children: "Confirm Remove Admin"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => setConfirmRemoveId(null),
														className: "px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-600 hover:bg-white",
														children: "Cancel"
													})]
												})
											]
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx(InlineNoticeBox, { notice: editNotice })
								]
							})]
						}, member.adminId);
					})
				})]
			})
		]
	});
};
// src/components/AdminThemePanel.tsx
var HEX_RE = /^#[0-9A-Fa-f]{6}$/;
var COLOR_FIELDS = [
	{
		key: "primary",
		label: "Primary Brand",
		hint: "Main buttons, links & highlights"
	},
	{
		key: "primaryDark",
		label: "Deep / Sidebar",
		hint: "Sidebar, header titles & status bar"
	},
	{
		key: "primaryHover",
		label: "Button Hover",
		hint: "Pressed & hover state for buttons"
	},
	{
		key: "accent",
		label: "Accent Glow",
		hint: "Loading indicators & focus rings"
	},
	{
		key: "tint",
		label: "Soft Tint",
		hint: "Light highlighted cards & badges"
	},
	{
		key: "pageBg",
		label: "Page Background",
		hint: "Overall app backdrop color"
	},
	{
		key: "borderTint",
		label: "Soft Border",
		hint: "Tinted outlines & card dividers"
	}
];
var AdminThemePanel = () => {
	const [presets, setPresets] = import_react.useState([]);
	const [draft, setDraft] = import_react.useState(DEFAULT_SITE_THEME);
	const [savedTheme, setSavedTheme] = import_react.useState(DEFAULT_SITE_THEME);
	const savedThemeRef = import_react.useRef(DEFAULT_SITE_THEME);
	savedThemeRef.current = savedTheme;
	const [loading, setLoading] = import_react.useState(true);
	const [saving, setSaving] = import_react.useState(false);
	const loadTheme = import_react.useCallback(async () => {
		setLoading(true);
		try {
			const res = await apiRequest("/api/admin/theme");
			const current = res.theme || DEFAULT_SITE_THEME;
			setPresets(res.presets || []);
			setDraft(current);
			setSavedTheme(current);
			applySiteTheme(current, true);
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load theme settings."
			});
		} finally {
			setLoading(false);
		}
	}, []);
	import_react.useEffect(() => {
		loadTheme();
	}, [loadTheme]);
	import_react.useEffect(() => {
		if (!loading) applySiteTheme(draft, false);
	}, [draft, loading]);
	import_react.useEffect(() => {
		return () => {
			applySiteTheme(savedThemeRef.current, false);
		};
	}, []);
	const handleSelectPreset = (preset) => {
		setDraft({
			presetId: preset.presetId,
			primary: preset.primary,
			primaryDark: preset.primaryDark,
			primaryHover: preset.primaryHover,
			accent: preset.accent,
			tint: preset.tint,
			pageBg: preset.pageBg,
			borderTint: preset.borderTint,
			updatedAt: draft.updatedAt
		});
	};
	const handleColorChange = (key, value) => {
		const normalized = value.startsWith("#") ? value.toUpperCase() : `#${value.toUpperCase()}`;
		setDraft((prev) => ({
			...prev,
			presetId: "custom",
			[key]: normalized.slice(0, 7)
		}));
	};
	const isAllValidHex = COLOR_FIELDS.every((f) => HEX_RE.test(draft[f.key]));
	const handleSave = async () => {
		if (!isAllValidHex) {
			showToast({
				kind: "error",
				text: "Please enter valid 6-digit hex colors (like #0F4C81)."
			});
			return;
		}
		setSaving(true);
		try {
			const res = await apiRequest("/api/admin/theme", {
				method: "PUT",
				body: JSON.stringify({
					presetId: draft.presetId,
					primary: draft.primary,
					primaryDark: draft.primaryDark,
					primaryHover: draft.primaryHover,
					accent: draft.accent,
					tint: draft.tint,
					pageBg: draft.pageBg,
					borderTint: draft.borderTint
				})
			});
			setSavedTheme(res.theme);
			setDraft(res.theme);
			applySiteTheme(res.theme, true);
			showToast({
				kind: "success",
				text: "Website theme saved and applied for all users."
			});
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to save website theme."
			});
		} finally {
			setSaving(false);
		}
	};
	const handleResetDefault = () => {
		setDraft({ ...DEFAULT_SITE_THEME });
	};
	const handleRevertUnsaved = () => {
		setDraft(savedTheme);
		applySiteTheme(savedTheme, false);
	};
	const hasUnsavedChanges = COLOR_FIELDS.some((f) => draft[f.key] !== savedTheme[f.key]) || draft.presetId !== savedTheme.presetId;
	if (loading) return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "rounded-xl bg-white border border-slate-200 p-10 text-center",
		children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "w-7 h-7 rounded-full border-2 border-[#0D5C2F] border-t-transparent animate-spin mx-auto" }), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
			className: "mt-3 text-xs text-slate-500 font-medium",
			children: "Loading theme settings…"
		})]
	});
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-6",
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "rounded-xl bg-white border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex items-start gap-3",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "w-10 h-10 rounded-xl bg-[#EEF6F1] border border-[#C6E0D0] flex items-center justify-center shrink-0",
					children: /* @__PURE__ */ import_jsx_runtime.jsx(Palette, { className: "w-5 h-5 text-[#0D5C2F]" })
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
					className: "font-display text-base font-bold text-[#083D1F]",
					children: "Website Theme & Brand Colors"
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
					className: "text-xs text-slate-600 mt-0.5 max-w-xl",
					children: [
						"Preview colors live across the Admin Console, then click ",
						/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "Save Theme for All Users" }),
						" to update every customer portal, browser tab bar, and deployment immediately."
					]
				})] })]
			}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [
					hasUnsavedChanges && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: handleRevertUnsaved,
						className: "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50",
						children: "Discard Changes"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: handleResetDefault,
						className: "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(RotateCcw, { className: "w-3.5 h-3.5" }), "Reset Default"]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: handleSave,
						disabled: saving || !isAllValidHex,
						className: "inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(Save, { className: "w-3.5 h-3.5" }), saving ? "Saving…" : "Save Theme for All Users"]
					})
				]
			})]
		}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "grid grid-cols-1 lg:grid-cols-3 gap-6",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "lg:col-span-2 space-y-6",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-xl bg-white border border-slate-200 p-5 space-y-4",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center justify-between gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "font-display text-sm font-bold text-[#083D1F]",
							children: "Curated Color Presets"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "text-[11px] font-medium text-slate-500",
							children: "Click any palette to preview instantly"
						})]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
						children: presets.map((preset) => {
							const active = draft.presetId === preset.presetId;
							return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: () => handleSelectPreset(preset),
								className: `rounded-xl border p-3.5 text-left transition-all ${active ? "border-[#0D5C2F] bg-[#EEF6F1] ring-1 ring-[#0D5C2F]" : "border-slate-200 bg-white hover:border-slate-300"}`,
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center justify-between gap-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex items-center gap-1.5",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "w-5 h-5 rounded-full border border-black/10",
													style: { backgroundColor: preset.primaryDark }
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "w-5 h-5 rounded-full border border-black/10 -ml-2",
													style: { backgroundColor: preset.primary }
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "w-5 h-5 rounded-full border border-black/10 -ml-2",
													style: { backgroundColor: preset.accent }
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "w-5 h-5 rounded-full border border-black/10 -ml-2",
													style: { backgroundColor: preset.tint }
												})
											]
										}), active ? /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D5C2F]",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Check, { className: "w-3.5 h-3.5" }), "Selected"]
										}) : preset.presetId === "ocean" ? /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Sparkles, { className: "w-3 h-3" }), "Logo Match"]
										}) : null]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "mt-2.5 text-sm font-bold text-slate-900",
										children: preset.label
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "text-[11px] text-slate-500 mt-0.5",
										children: preset.description
									})
								]
							}, preset.presetId);
						})
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-xl bg-white border border-slate-200 p-5 space-y-4",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
						className: "font-display text-sm font-bold text-[#083D1F]",
						children: "Fine-Tune Custom Colors"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-xs text-slate-500 mt-0.5",
						children: "Pick any color visually or paste a 6-digit hex code. Semantic status indicators (success, pending, error) stay clearly readable."
					})] }), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
						children: COLOR_FIELDS.map((field) => {
							const value = draft[field.key];
							const valid = HEX_RE.test(value);
							return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: `rounded-lg border p-3 flex items-center gap-3 ${valid ? "border-slate-200 bg-slate-50/60" : "border-red-300 bg-red-50/50"}`,
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "color",
									"aria-label": field.label,
									value: valid ? value : DEFAULT_SITE_THEME[field.key],
									onChange: (e) => handleColorChange(field.key, e.target.value),
									className: "w-10 h-10 rounded-lg border border-slate-300 cursor-pointer shrink-0 bg-transparent p-0.5"
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "min-w-0 flex-1",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "text-xs font-semibold text-slate-800",
											children: field.label
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "text-[11px] text-slate-500 truncate",
											children: field.hint
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											value,
											onChange: (e) => handleColorChange(field.key, e.target.value),
											spellCheck: false,
											maxLength: 7,
											className: "mt-1.5 w-24 rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-xs text-slate-800 uppercase"
										})
									]
								})]
							}, field.key);
						})
					})]
				})]
			}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "space-y-4",
				children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-xl bg-white border border-slate-200 overflow-hidden sticky top-20",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "px-4 py-3.5 text-white flex items-center gap-2.5",
						style: { backgroundColor: HEX_RE.test(draft.primaryDark) ? draft.primaryDark : "#083D1F" },
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("img", {
							src: "/brand-icon.png?v=2",
							alt: "SmartVarfy",
							className: "w-8 h-8 rounded-lg object-contain shrink-0"
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "font-display text-sm font-bold leading-tight",
							children: "SmartVarfy"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-[10px] text-white/75 leading-tight",
							children: "Live Theme Preview"
						})] })]
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "p-4 space-y-3",
						style: { backgroundColor: HEX_RE.test(draft.pageBg) ? draft.pageBg : "#F3F6F4" },
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl p-3.5 border",
								style: {
									backgroundColor: HEX_RE.test(draft.tint) ? draft.tint : "#EEF6F1",
									borderColor: HEX_RE.test(draft.borderTint) ? draft.borderTint : "#C6E0D0"
								},
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-[11px] font-semibold",
									style: { color: HEX_RE.test(draft.primary) ? draft.primary : "#0D5C2F" },
									children: "Wallet Balance"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "font-mono text-xl font-bold mt-0.5 tabular-nums",
									style: { color: HEX_RE.test(draft.primaryDark) ? draft.primaryDark : "#083D1F" },
									children: "₦12,500.00"
								})]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl bg-white border border-slate-200 p-3.5 space-y-2.5",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-2 text-xs font-semibold text-slate-800",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, {
											className: "w-4 h-4 shrink-0",
											style: { color: HEX_RE.test(draft.accent) ? draft.accent : "#10B981" }
										}), "NIN Verification & VTU"]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										disabled: true,
										className: "w-full rounded-lg py-2 text-xs font-semibold text-white cursor-default",
										style: { backgroundColor: HEX_RE.test(draft.primary) ? draft.primary : "#0D5C2F" },
										children: "Primary Action Button"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										disabled: true,
										className: "w-full rounded-lg py-2 text-xs font-semibold border cursor-default",
										style: {
											borderColor: HEX_RE.test(draft.borderTint) ? draft.borderTint : "#C6E0D0",
											backgroundColor: HEX_RE.test(draft.tint) ? draft.tint : "#EEF6F1",
											color: HEX_RE.test(draft.primary) ? draft.primary : "#0D5C2F"
										},
										children: "Secondary Surface Button"
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-[11px] text-slate-500 text-center",
								children: savedTheme.updatedAt ? `Last saved: ${new Date(savedTheme.updatedAt).toLocaleString()}` : "Currently using the default Forest Green theme."
							})
						]
					})]
				})
			})]
		})]
	});
};
// src/components/AdminNinModificationsPanel.tsx
function readFileAsBase64(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
		reader.onerror = () => reject(/* @__PURE__ */ new Error("Could not read the selected file."));
		reader.readAsDataURL(file);
	});
}
function formatBytes(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / 1048576).toFixed(2)} MB`;
}
function recordToStageChoice(r) {
	const s = (r.status || "").toLowerCase();
	if (s === "succeeded") return "successful";
	if (s === "processing") return "processing";
	if (s === "failed") {
		if (r.outcomeLabel === "Failed" || (r.providerStatus || "").toUpperCase() === "FAILED") return "failed";
		return "rejected";
	}
	return "pending";
}
function stageChoiceToPayload(choice) {
	if (choice === "successful") return {
		status: "succeeded",
		outcome: "successful"
	};
	if (choice === "failed") return {
		status: "failed",
		outcome: "failed"
	};
	if (choice === "rejected") return {
		status: "failed",
		outcome: "rejected"
	};
	if (choice === "processing") return { status: "processing" };
	return { status: "pending" };
}
function displayStatusText(r) {
	return r.outcomeLabel || (r.status === "succeeded" ? "Successful" : r.status);
}
var AdminNinModificationsPanel = ({ canManagePricing, initialSubTab = "orders", focusReference, onFocusHandled, onRequestActioned, onPricingSaved, onCountsChange }) => {
	const [subTab, setSubTab] = import_react.useState(initialSubTab === "pricing" && canManagePricing ? "pricing" : "orders");
	const [records, setRecords] = import_react.useState([]);
	const [requestCounts, setRequestCounts] = import_react.useState({
		total: 0,
		pending: 0,
		processing: 0,
		successful: 0,
		failed: 0,
		rejected: 0,
		deleted: 0
	});
	const [loading, setLoading] = import_react.useState(true);
	const [search, setSearch] = import_react.useState("");
	const [statusFilter, setStatusFilter] = import_react.useState("all");
	const [modeFilter, setModeFilter] = import_react.useState("all");
	const [updatingRef, setUpdatingRef] = import_react.useState(null);
	const [pendingFailure, setPendingFailure] = import_react.useState(null);
	const [selected, setSelected] = import_react.useState(null);
	const [loadingDetail, setLoadingDetail] = import_react.useState(false);
	const [stageDraft, setStageDraft] = import_react.useState("pending");
	const [trackingDraft, setTrackingDraft] = import_react.useState("");
	const [noteDraft, setNoteDraft] = import_react.useState("");
	const [refundDraft, setRefundDraft] = import_react.useState(false);
	const [resultFileDraft, setResultFileDraft] = import_react.useState(null);
	const [savingUpdate, setSavingUpdate] = import_react.useState(false);
	const resultInputRef = import_react.useRef(null);
	const [filePreview, setFilePreview] = import_react.useState(null);
	const [loadingPreviewKey, setLoadingPreviewKey] = import_react.useState(null);
	const [pricesNaira, setPricesNaira] = import_react.useState({});
	const [affidavitFeeNaira, setAffidavitFeeNaira] = import_react.useState("");
	const [savingPricing, setSavingPricing] = import_react.useState(false);
	const [pricingLoaded, setPricingLoaded] = import_react.useState(false);
	import_react.useEffect(() => {
		if (initialSubTab === "pricing" && canManagePricing) setSubTab("pricing");
		else if (initialSubTab === "orders") setSubTab("orders");
	}, [initialSubTab, canManagePricing]);
	const clearFilePreview = import_react.useCallback(() => {
		setFilePreview((prev) => {
			if (prev?.url) URL.revokeObjectURL(prev.url);
			return null;
		});
	}, []);
	import_react.useEffect(() => {
		return () => {
			setFilePreview((prev) => {
				if (prev?.url) URL.revokeObjectURL(prev.url);
				return null;
			});
		};
	}, []);
	const loadRequestCounts = import_react.useCallback(async (silent = false) => {
		try {
			const [countResult, recordsResult] = await Promise.all([apiRequest("/api/admin/nin-modifications/counts").catch(() => null), apiRequest("/api/admin/nin-modifications?q=&status=all&mode=all").catch(() => null)]);
			const base = countResult?.counts || {
				total: 0,
				pending: 0,
				processing: 0,
				successful: 0,
				failed: 0,
				rejected: 0,
				deleted: 0
			};
			const rows = recordsResult?.records;
			const next = rows ? rows.reduce((acc, record) => {
				acc.total += 1;
				const outcome = record.outcomeLabel || (record.status === "succeeded" ? "Successful" : record.status === "processing" ? "Processing" : record.status === "failed" && (record.providerStatus || "").toUpperCase() !== "FAILED" ? "Rejected" : record.status === "failed" ? "Failed" : "Pending");
				if (outcome === "Successful") acc.successful += 1;
				else if (outcome === "Processing") acc.processing += 1;
				else if (outcome === "Failed") acc.failed += 1;
				else if (outcome === "Rejected") acc.rejected += 1;
				else acc.pending += 1;
				return acc;
			}, {
				total: 0,
				pending: 0,
				processing: 0,
				successful: 0,
				failed: 0,
				rejected: 0,
				deleted: base.deleted
			}) : base;
			if (!countResult && !recordsResult) throw new Error("Unable to load modification counts or requests.");
			setRequestCounts(next);
			onCountsChange?.(next);
		} catch (err) {
			if (!silent) showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load modification counts."
			});
		}
	}, [onCountsChange]);
	const loadRecords = import_react.useCallback(async (silent = false) => {
		if (!silent) setLoading(true);
		try {
			const qs = new URLSearchParams({
				q: search,
				status: statusFilter,
				mode: modeFilter
			});
			const res = await apiRequest(`/api/admin/nin-modifications?${qs}`);
			setRecords(res.records || []);
		} catch (err) {
			if (!silent) showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load submissions."
			});
		} finally {
			if (!silent) setLoading(false);
		}
	}, [
		search,
		statusFilter,
		modeFilter
	]);
	const loadPricing = import_react.useCallback(async () => {
		if (!canManagePricing) return;
		try {
			const res = await apiRequest("/api/admin/nin-modifications/pricing");
			const next = {};
			for (const opt of ALL_NIN_MOD_OPTIONS) {
				const kobo = res.pricing?.pricesKobo?.[opt.key] ?? opt.defaultPriceKobo;
				next[opt.key] = String(kobo / 100);
			}
			setPricesNaira(next);
			setAffidavitFeeNaira(String((res.pricing?.affidavitAssistanceFeeKobo ?? 2e5) / 100));
			setPricingLoaded(true);
		} catch (err) {
			setPricingLoaded(false);
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load pricing."
			});
		}
	}, [canManagePricing]);
	import_react.useEffect(() => {
		loadRecords();
		loadRequestCounts();
		const pollId = window.setInterval(() => {
			loadRecords(true);
			loadRequestCounts(true);
		}, 15e3);
		return () => window.clearInterval(pollId);
	}, [loadRecords, loadRequestCounts]);
	import_react.useEffect(() => {
		if (subTab === "pricing") loadPricing();
	}, [subTab, loadPricing]);
	const applyQuickStage = async (reference, choice, extra) => {
		const current = records.find((record) => record.reference === reference);
		const confirmStatusChange = (current ? recordToStageChoice(current) : null) === "successful" && choice !== "successful";
		if (confirmStatusChange && !window.confirm(`This request is already marked Successful. Do you want to change it to ${choice.charAt(0).toUpperCase() + choice.slice(1)}? The customer may already have received a success notification.`)) return;
		const payload = stageChoiceToPayload(choice);
		setUpdatingRef(reference);
		try {
			const res = await apiRequest(`/api/admin/nin-modifications/${encodeURIComponent(reference)}`, {
				method: "PATCH",
				body: JSON.stringify({
					status: payload.status,
					...payload.outcome ? { outcome: payload.outcome } : {},
					...confirmStatusChange ? { confirmStatusChange: true } : {},
					...extra?.note !== void 0 ? { resultNote: extra.note.trim() } : {},
					...payload.status === "failed" && extra?.refundCustomer ? { refundCustomer: true } : {}
				})
			});
			showToast({
				kind: "success",
				text: res.message
			});
			await onRequestActioned?.(reference);
			setPendingFailure(null);
			await Promise.all([loadRecords(), loadRequestCounts()]);
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to update stage."
			});
		} finally {
			setUpdatingRef(null);
		}
	};
	const handleDeleteRequest = async (reference) => {
		if (!window.confirm(`Permanently delete NIN Modification request ${reference}? This removes it from customer history and does not refund the customer's payment.`)) return;
		setUpdatingRef(reference);
		try {
			const res = await apiRequest(`/api/admin/nin-modifications/${encodeURIComponent(reference)}/delete`, { method: "POST" });
			showToast({
				kind: "success",
				text: res.message || "Modification request deleted."
			});
			await onRequestActioned?.(reference);
			if (selected?.reference === reference) closeModal();
			await Promise.all([loadRecords(), loadRequestCounts()]);
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to delete modification request."
			});
		} finally {
			setUpdatingRef(null);
		}
	};
	const openOrder = import_react.useCallback(async (reference) => {
		clearFilePreview();
		setLoadingDetail(true);
		setSelected(null);
		setResultFileDraft(null);
		setRefundDraft(false);
		if (resultInputRef.current) resultInputRef.current.value = "";
		try {
			const res = await apiRequest(`/api/admin/nin-modifications/${encodeURIComponent(reference)}`);
			setSelected(res.record);
			setStageDraft(recordToStageChoice(res.record));
			setTrackingDraft(res.record.trackingId || "");
			setNoteDraft(res.record.resultNote || "");
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load submission details."
			});
		} finally {
			setLoadingDetail(false);
		}
	}, [clearFilePreview]);
	import_react.useEffect(() => {
		if (!focusReference) return;
		openOrder(focusReference);
		onFocusHandled?.();
	}, [
		focusReference,
		openOrder,
		onFocusHandled
	]);
	const closeModal = () => {
		clearFilePreview();
		setSelected(null);
		setResultFileDraft(null);
	};
	const handlePreviewFile = async (key, url, fileName, label) => {
		setLoadingPreviewKey(key);
		try {
			const { blob, mimeType, filename } = await fetchAuthenticatedFileBlob(url.includes("?") ? `${url}&inline=1` : `${url}?inline=1`);
			const objectUrl = URL.createObjectURL(blob);
			setFilePreview((prev) => {
				if (prev?.url) URL.revokeObjectURL(prev.url);
				return {
					url: objectUrl,
					mimeType: mimeType || blob.type || "application/octet-stream",
					fileName: filename || fileName,
					label
				};
			});
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to preview document."
			});
		} finally {
			setLoadingPreviewKey(null);
		}
	};
	const handleResultFileChange = async (e) => {
		const file = e.target.files?.[0];
		if (!file) {
			setResultFileDraft(null);
			return;
		}
		if (file.size > 5242880) {
			showToast({
				kind: "error",
				text: "Result document cannot exceed 5 MB."
			});
			e.target.value = "";
			return;
		}
		try {
			const dataBase64 = await readFileAsBase64(file);
			setResultFileDraft({
				fileName: file.name,
				mimeType: file.type || "application/octet-stream",
				sizeBytes: file.size,
				dataBase64
			});
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not read file."
			});
		}
	};
	const handleSaveOrder = async (e) => {
		e.preventDefault();
		if (!selected) return;
		const confirmStatusChange = recordToStageChoice(selected) === "successful" && stageDraft !== "successful";
		if (confirmStatusChange && !window.confirm(`This request is already marked Successful. Do you want to change it to ${stageDraft.charAt(0).toUpperCase() + stageDraft.slice(1)}? The customer may already have received a success notification.`)) return;
		const payload = stageChoiceToPayload(stageDraft);
		setSavingUpdate(true);
		try {
			const res = await apiRequest(`/api/admin/nin-modifications/${encodeURIComponent(selected.reference)}`, {
				method: "PATCH",
				body: JSON.stringify({
					status: payload.status,
					...payload.outcome ? { outcome: payload.outcome } : {},
					...confirmStatusChange ? { confirmStatusChange: true } : {},
					trackingId: trackingDraft.trim(),
					resultNote: noteDraft.trim(),
					refundCustomer: payload.status === "failed" && refundDraft,
					...resultFileDraft ? { resultFile: {
						fieldLabel: "Result Document",
						fileName: resultFileDraft.fileName,
						mimeType: resultFileDraft.mimeType,
						dataBase64: resultFileDraft.dataBase64
					} } : {}
				})
			});
			showToast({
				kind: "success",
				text: res.message
			});
			await onRequestActioned?.(selected.reference);
			closeModal();
			await Promise.all([loadRecords(), loadRequestCounts()]);
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to save update."
			});
		} finally {
			setSavingUpdate(false);
		}
	};
	const handleSavePricing = async (e) => {
		e.preventDefault();
		setSavingPricing(true);
		try {
			const pricesKobo = {};
			for (const opt of ALL_NIN_MOD_OPTIONS) {
				const val = Number(pricesNaira[opt.key]);
				if (!Number.isFinite(val) || val < 1) {
					showToast({
						kind: "error",
						text: `Enter a valid price for ${opt.label}.`
					});
					setSavingPricing(false);
					return;
				}
				pricesKobo[opt.key] = Math.round(val * 100);
			}
			const fee = Number(affidavitFeeNaira);
			if (!Number.isFinite(fee) || fee < 0) {
				showToast({
					kind: "error",
					text: "Enter a valid Affidavit assistance fee."
				});
				setSavingPricing(false);
				return;
			}
			const saved = await apiRequest("/api/admin/nin-modifications/pricing", {
				method: "PUT",
				body: JSON.stringify({
					pricesKobo,
					affidavitAssistanceFeeKobo: Math.round(fee * 100)
				})
			});
			if (!saved.ok || !saved.pricing?.pricesKobo) throw new Error("The server did not confirm that the new prices were saved.");
			const persistedInputs = {};
			for (const opt of ALL_NIN_MOD_OPTIONS) persistedInputs[opt.key] = String((saved.pricing.pricesKobo[opt.key] ?? pricesKobo[opt.key]) / 100);
			setPricesNaira(persistedInputs);
			setAffidavitFeeNaira(String(saved.pricing.affidavitAssistanceFeeKobo / 100));
			setPricingLoaded(true);
			await onPricingSaved?.();
			showToast({
				kind: "success",
				text: "Prices were saved by the server. Customers will be charged the saved database price."
			});
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to save prices."
			});
		} finally {
			setSavingPricing(false);
		}
	};
	const handleDownload = async (url, fallbackName) => {
		try {
			await downloadAuthenticatedFile(url, fallbackName);
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Download failed."
			});
		}
	};
	const previewIsImage = Boolean(filePreview && filePreview.mimeType.startsWith("image/"));
	const previewIsPdf = Boolean(filePreview && filePreview.mimeType === "application/pdf");
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-5",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
					className: "font-display text-base font-bold text-[#083D1F]",
					children: "NIN Modifications, DOB Gaps & Birth Attestations"
				}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "text-xs text-slate-500 mt-0.5",
					children: "Preview and download customer files, move each order through Pending → Processing → Successful / Failed / Rejected, and set prices for every modification type."
				})] }), canManagePricing && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "inline-flex rounded-lg bg-slate-200/80 p-1 text-xs font-semibold",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => setSubTab("orders"),
						className: `rounded-md px-3 py-1.5 ${subTab === "orders" ? "bg-white text-[#083D1F] shadow-sm" : "text-slate-600"}`,
						children: "Work Orders"
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: () => setSubTab("pricing"),
						className: `inline-flex items-center gap-1 rounded-md px-3 py-1.5 ${subTab === "pricing" ? "bg-white text-[#083D1F] shadow-sm" : "text-slate-600"}`,
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(Settings2, { className: "w-3.5 h-3.5" }), "Pricing"]
					})]
				})]
			}),
			subTab === "orders" && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7 gap-3",
				children: [
					{
						key: "all",
						label: "All Modifications",
						value: requestCounts.total,
						tone: "text-[#083D1F]",
						border: "hover:border-[#0D5C2F]"
					},
					{
						key: "pending",
						label: "Pending",
						value: requestCounts.pending,
						tone: "text-amber-700",
						border: "hover:border-amber-500"
					},
					{
						key: "processing",
						label: "Processing",
						value: requestCounts.processing,
						tone: "text-sky-700",
						border: "hover:border-sky-500"
					},
					{
						key: "succeeded",
						label: "Successful",
						value: requestCounts.successful,
						tone: "text-emerald-700",
						border: "hover:border-emerald-600"
					},
					{
						key: "failed",
						label: "Failed",
						value: requestCounts.failed,
						tone: "text-red-700",
						border: "hover:border-red-400"
					},
					{
						key: "rejected",
						label: "Rejected",
						value: requestCounts.rejected,
						tone: "text-rose-700",
						border: "hover:border-rose-500"
					},
					{
						key: "deleted",
						label: "Deleted",
						value: requestCounts.deleted,
						tone: "text-slate-600",
						border: "border-slate-200"
					}
				].map((item) => item.key === "deleted" ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-xl bg-slate-50 border border-slate-200 p-3 text-left",
					title: "Historical count from the audit log; deleted requests are permanently removed from customer history.",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "block text-[11px] font-medium text-slate-500",
							children: item.label
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: `mt-1 block font-mono text-2xl font-semibold tabular-nums ${item.tone}`,
							children: item.value
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "mt-1 block text-[10px] font-semibold text-slate-500",
							children: "Audit history"
						})
					]
				}, item.key) : /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: () => setStatusFilter(item.key),
					className: `min-w-0 rounded-xl bg-white border border-slate-200 ${item.border} p-3 text-left shadow-sm transition-colors`,
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "block break-words text-xs font-semibold leading-tight text-slate-500",
							children: item.label
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: `mt-2 block font-mono text-2xl font-semibold tabular-nums ${item.tone}`,
							children: item.value
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "mt-1 block text-[10px] font-semibold text-slate-500",
							children: statusFilter === item.key ? "Currently viewing" : "View requests →"
						})
					]
				}, item.key))
			}),
			subTab === "orders" ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center gap-3",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "relative flex-1 min-w-[220px] max-w-sm",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(Search, { className: "w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
							type: "text",
							value: search,
							onChange: (e) => setSearch(e.target.value),
							placeholder: "Search ref, email, tracking ID…",
							className: "w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
						value: modeFilter,
						onChange: (e) => setModeFilter(e.target.value),
						className: "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "all",
								children: "All Forms"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "standard",
								children: "NIN Modification"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "dob_gap",
								children: "DOB Gap (6–35 yrs)"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "attestation",
								children: "Attestation Form"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "delink_mod",
								children: "Mod with Delink Issue"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "self_unlinking",
								children: "Self-Service Unlinking"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
						value: statusFilter,
						onChange: (e) => setStatusFilter(e.target.value),
						className: "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "all",
								children: "All Statuses"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "pending",
								children: "Pending"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "processing",
								children: "Processing"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "succeeded",
								children: "Successful"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "failed",
								children: "Failed"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("option", {
								value: "rejected",
								children: "Rejected"
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: () => void loadRecords(),
						className: "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(RefreshCw, { className: "w-3.5 h-3.5" }), "Refresh"]
					})
				]
			}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "space-y-3",
				children: loading ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "rounded-xl bg-white border border-slate-200 py-10 text-center text-xs text-slate-500",
					children: "Loading work orders…"
				}) : records.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "rounded-xl bg-white border border-slate-200 py-10 text-center text-xs text-slate-500",
					children: "No modification submissions found."
				}) : records.map((r) => {
					const currentStage = recordToStageChoice(r);
					const isBusy = updatingRef === r.reference;
					const isFinal = currentStage === "successful" || currentStage === "failed" || currentStage === "rejected";
					const confirmingFail = pendingFailure?.reference === r.reference;
					return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl bg-white border border-slate-200 p-4 space-y-3 shadow-sm",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-start justify-between gap-3",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "min-w-0 space-y-1",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center gap-x-3 gap-y-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-mono text-xs font-bold text-[#083D1F]",
												children: r.reference
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "text-xs font-semibold text-slate-900",
												children: r.serviceType
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: displayStatusText(r) })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "text-xs text-slate-600",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
												className: "font-medium text-slate-800",
												children: r.customerName
											}),
											" (",
											r.customerEmail,
											")",
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "mx-2 text-slate-300",
												children: "·"
											}),
											formatDateTime(r.createdAt)
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["Amount: ", /* @__PURE__ */ import_jsx_runtime.jsx("strong", {
												className: "font-mono text-[#083D1F]",
												children: formatNaira(r.amountChargedKobo)
											})] }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: ["Tracking ID: ", /* @__PURE__ */ import_jsx_runtime.jsx("strong", {
												className: "font-mono text-slate-700",
												children: r.trackingId || "Not set"
											})] }),
											r.hasAttachments ? /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "inline-flex items-center gap-1 text-[#0D5C2F] font-semibold",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx(FileText, { className: "w-3.5 h-3.5" }),
													r.attachmentCount,
													" customer file",
													r.attachmentCount === 1 ? "" : "s"
												]
											}) : /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "No files attached" }),
											r.hasResultFile && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "inline-flex items-center gap-1 text-emerald-700 font-semibold",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-3.5 h-3.5" }), "Result uploaded"]
											})
										]
									})
								]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-center gap-2 shrink-0",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									disabled: isBusy,
									onClick: () => void handleDeleteRequest(r.reference),
									className: "inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(Trash2, { className: "w-3.5 h-3.5" }), "Delete"]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: () => void openOrder(r.reference),
									className: "inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-3 py-2 text-xs font-semibold text-white shrink-0",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(Eye, { className: "w-3.5 h-3.5" }), "Review & Files"]
								})]
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "border-t border-slate-100 pt-3",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center gap-2 text-[11px]",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-semibold text-slate-500 mr-1",
										children: "Stages:"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										disabled: isBusy,
										onClick: () => void applyQuickStage(r.reference, "pending"),
										className: `inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${currentStage === "pending" ? "border-amber-500 bg-amber-50 text-amber-900" : currentStage === "processing" || isFinal ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-amber-50" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`,
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(Clock, { className: "w-3 h-3" }), "1. Pending"]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-slate-300",
										children: "→"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										disabled: isBusy,
										onClick: () => void applyQuickStage(r.reference, "processing"),
										className: `inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${currentStage === "processing" ? "border-sky-500 bg-sky-50 text-sky-900" : isFinal ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-sky-50" : "border-slate-200 bg-white text-slate-600 hover:bg-sky-50"}`,
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(RefreshCw, { className: "w-3 h-3" }), "2. Processing"]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-slate-300",
										children: "→"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "inline-flex flex-wrap items-center gap-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-semibold text-slate-500 mr-0.5",
												children: "3."
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												disabled: isBusy,
												onClick: () => void applyQuickStage(r.reference, "successful"),
												className: `inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${currentStage === "successful" ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 bg-white text-emerald-700 hover:bg-emerald-50"}`,
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-3 h-3" }), "Successful"]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												disabled: isBusy,
												onClick: () => setPendingFailure({
													reference: r.reference,
													choice: "failed",
													amountChargedKobo: r.amountChargedKobo,
													note: r.resultNote || "",
													refundCustomer: false
												}),
												className: `inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${currentStage === "failed" ? "border-red-600 bg-red-600 text-white" : "border-slate-200 bg-white text-red-700 hover:bg-red-50"}`,
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleX, { className: "w-3 h-3" }), "Failed"]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												disabled: isBusy,
												onClick: () => setPendingFailure({
													reference: r.reference,
													choice: "rejected",
													amountChargedKobo: r.amountChargedKobo,
													note: r.resultNote || "",
													refundCustomer: false
												}),
												className: `inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors disabled:opacity-60 ${currentStage === "rejected" ? "border-red-700 bg-red-700 text-white" : "border-slate-200 bg-white text-red-700 hover:bg-red-50"}`,
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleX, { className: "w-3 h-3" }), "Rejected"]
											})
										]
									}),
									isBusy && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
										className: "inline-flex items-center gap-1 text-slate-500 ml-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-3 h-3 animate-spin" }), "Updating…"]
									})
								]
							}), confirmingFail && pendingFailure && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "mt-3 rounded-lg border border-red-200 bg-red-50 p-3 space-y-2 text-xs",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "font-semibold text-red-900",
										children: [
											"Mark ",
											r.reference,
											" as ",
											pendingFailure.choice === "failed" ? "Failed" : "Rejected"
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "text",
										value: pendingFailure.note,
										onChange: (e) => setPendingFailure((prev) => prev ? {
											...prev,
											note: e.target.value
										} : null),
										placeholder: "Optional reason or note shown to the customer…",
										className: "w-full rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
									}),
									r.isRefunded ? /* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "rounded-md bg-emerald-100 px-2.5 py-2 font-semibold text-emerald-800",
										children: "Refund already issued — this request cannot be refunded again."
									}) : /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "flex items-center gap-2 text-red-900 cursor-pointer",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "checkbox",
											checked: pendingFailure.refundCustomer,
											onChange: (e) => setPendingFailure((prev) => prev ? {
												...prev,
												refundCustomer: e.target.checked
											} : null),
											className: "h-4 w-4 accent-[#0D5C2F]"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: [
											"Refund ",
											formatNinModPrice(pendingFailure.amountChargedKobo),
											" back to customer's wallet"
										] })]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-2 pt-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											disabled: isBusy,
											onClick: () => void applyQuickStage(r.reference, pendingFailure.choice, {
												note: pendingFailure.note,
												refundCustomer: pendingFailure.refundCustomer
											}),
											className: "rounded-md bg-red-700 hover:bg-red-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60",
											children: ["Confirm ", pendingFailure.choice === "failed" ? "Failed" : "Rejected"]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => setPendingFailure(null),
											className: "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50",
											children: "Cancel"
										})]
									})
								]
							})]
						})]
					}, r.reference);
				})
			})] }) : /* @__PURE__ */ import_jsx_runtime.jsxs("form", {
				onSubmit: handleSavePricing,
				className: "rounded-xl bg-white border border-slate-200 p-5 space-y-5",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center justify-between gap-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
						className: "font-display text-sm font-bold text-[#083D1F]",
						children: "Customer Pricing (₦)"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-xs text-slate-500",
						children: "Set the exact price for every modification type. Saved prices update the landing page, customer dashboard tile, modification forms, and checkout immediately."
					})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "submit",
						disabled: savingPricing || !pricingLoaded,
						className: "inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(Save, { className: "w-3.5 h-3.5" }), savingPricing ? "Saving…" : "Save Prices"]
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3",
					children: [ALL_NIN_MOD_OPTIONS.map((opt) => /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
						className: "rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1 text-xs",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "block font-semibold text-slate-800",
								children: opt.label
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "block text-[10px] uppercase tracking-wide text-slate-500",
								children: opt.mode === "standard" ? "NIN Modification" : opt.mode === "dob_gap" ? "DOB Gap (6–35 yrs)" : opt.mode === "delink_mod" ? "Mod with Delink Issue" : opt.mode === "self_unlinking" ? "Self-Service Unlinking" : "Attestation Form"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "number",
								min: 1,
								step: "1",
								required: true,
								value: pricesNaira[opt.key] ?? String(opt.defaultPriceKobo / 100),
								onChange: (e) => setPricesNaira((prev) => ({
									...prev,
									[opt.key]: e.target.value
								})),
								className: "w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900"
							})
						]
					}, opt.key)), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
						className: "rounded-lg border border-[#C6E0D0] bg-[#EEF6F1] p-3 space-y-1 text-xs",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "block font-semibold text-[#083D1F]",
								children: "Declaration of Age Assistance Fee"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "block text-[10px] uppercase tracking-wide text-[#0D5C2F]",
								children: "Attestation add-on"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "number",
								min: 0,
								step: "1",
								required: true,
								value: affidavitFeeNaira,
								onChange: (e) => setAffidavitFeeNaira(e.target.value),
								className: "w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm text-slate-900"
							})
						]
					})]
				})]
			}),
			(loadingDetail || selected) && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4",
				children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "bg-[#083D1F] px-5 py-4 text-white flex items-center justify-between shrink-0",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "font-display text-base font-bold",
							children: selected?.serviceType || "Loading work order…"
						}), selected && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
							className: "text-xs font-mono text-white/80",
							children: [
								selected.reference,
								" · ",
								selected.customerEmail
							]
						})] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: closeModal,
							"aria-label": "Close",
							className: "p-1 text-white/80 hover:text-white",
							children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-5 h-5" })
						})]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "p-5 overflow-y-auto space-y-5 text-xs",
						children: loadingDetail && !selected ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "py-12 text-center text-slate-500",
							children: "Decrypting submission…"
						}) : selected ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-[#EEF6F1] border border-[#C6E0D0] p-3",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[10px] text-slate-500",
										children: "Full NIN"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-mono font-bold text-[#083D1F]",
										children: selected.nin
									})] }),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[10px] text-slate-500",
										children: "Amount Paid"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-mono font-bold text-[#083D1F]",
										children: formatNaira(selected.amountChargedKobo)
									})] }),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[10px] text-slate-500",
										children: "Current Stage"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-semibold text-slate-800",
										children: displayStatusText(selected)
									})] }),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[10px] text-slate-500",
										children: "Submitted"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-slate-700",
										children: formatDateTime(selected.createdAt)
									})] })
								]
							}),
							selected.requestAffidavitAssistance && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 font-medium",
								children: [
									"Customer requested ",
									/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "Declaration of Age / Affidavit assistance" }),
									" (fee included in payment)."
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-1.5",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("h4", {
									className: "font-bold text-slate-800",
									children: "Submitted Form Details"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "divide-y divide-slate-100 rounded-lg border border-slate-200",
									children: Object.entries(selected.fields).map(([k, v]) => v ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "px-3 py-2 flex justify-between gap-4",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-slate-500 capitalize",
											children: k.replace(/([A-Z])/g, " $1")
										}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "font-medium text-slate-900 text-right",
											children: v
										})]
									}, k) : null)
								})]
							}),
							selected.attachments.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-2",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("h4", {
									className: "font-bold text-slate-800",
									children: "Customer Uploaded Documents"
								}), selected.attachments.map((att) => {
									const fileUrl = `/api/admin/nin-modifications/${encodeURIComponent(selected.reference)}/files/${att.index}`;
									const previewKey = `att-${att.index}`;
									return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "min-w-0 flex-1",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "font-semibold text-slate-900 truncate",
												children: att.fileName
											}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
												className: "text-[11px] text-slate-500",
												children: [
													att.fieldLabel,
													" · ",
													att.mimeType,
													" · ",
													formatBytes(att.sizeBytes)
												]
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex items-center gap-2 shrink-0",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												disabled: loadingPreviewKey === previewKey,
												onClick: () => void handlePreviewFile(previewKey, fileUrl, att.fileName, att.fieldLabel),
												className: "inline-flex items-center gap-1 rounded-md border border-[#0D5C2F]/30 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] disabled:opacity-60",
												children: [loadingPreviewKey === previewKey ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Eye, { className: "w-3.5 h-3.5" }), "Preview"]
											}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: () => void handleDownload(fileUrl, att.fileName),
												className: "inline-flex items-center gap-1 rounded-md bg-[#0D5C2F] hover:bg-[#0A4B26] px-2.5 py-1.5 text-[11px] font-semibold text-white",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), "Download"]
											})]
										})]
									}, att.index);
								})]
							}),
							filePreview && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl border border-[#C6E0D0] bg-slate-50 overflow-hidden",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex items-center justify-between gap-2 bg-[#EEF6F1] px-3 py-2 border-b border-[#C6E0D0]",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "font-bold text-[#083D1F] truncate",
											children: [
												filePreview.label,
												": ",
												filePreview.fileName
											]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "text-[10px] text-slate-600",
											children: filePreview.mimeType
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center gap-2 shrink-0",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("a", {
											href: filePreview.url,
											download: filePreview.fileName,
											className: "inline-flex items-center gap-1 rounded-md bg-[#0D5C2F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0A4B26]",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3 h-3" }), "Save File"]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: clearFilePreview,
											"aria-label": "Close preview",
											className: "p-1 text-slate-600 hover:text-slate-900",
											children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-4 h-4" })
										})]
									})]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "p-3 flex justify-center bg-slate-100",
									children: previewIsImage ? /* @__PURE__ */ import_jsx_runtime.jsx("img", {
										src: filePreview.url,
										alt: filePreview.fileName,
										className: "max-h-[460px] w-auto rounded-lg object-contain border border-slate-200 bg-white"
									}) : previewIsPdf ? /* @__PURE__ */ import_jsx_runtime.jsx("iframe", {
										title: filePreview.fileName,
										src: filePreview.url,
										className: "w-full h-[460px] rounded-lg border border-slate-200 bg-white"
									}) : /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "py-10 text-center space-y-2 text-slate-600",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: [
											"Inline preview is not available for ",
											filePreview.mimeType,
											"."
										] }), /* @__PURE__ */ import_jsx_runtime.jsxs("a", {
											href: filePreview.url,
											download: filePreview.fileName,
											className: "inline-flex items-center gap-1 rounded-md bg-[#0D5C2F] px-3 py-1.5 font-semibold text-white",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), "Download to View"]
										})]
									})
								})]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
								onSubmit: handleSaveOrder,
								className: "space-y-4 border-t border-slate-200 pt-4",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("h4", {
										className: "font-bold text-[#083D1F]",
										children: "Update Request Stage, Tracking ID & Result"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "block font-semibold text-slate-700",
											children: "Select Stage"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "grid grid-cols-2 sm:grid-cols-5 gap-2",
											children: [
												{
													id: "pending",
													label: "1. Pending",
													cls: "border-amber-500 bg-amber-50 text-amber-900"
												},
												{
													id: "processing",
													label: "2. Processing",
													cls: "border-sky-500 bg-sky-50 text-sky-900"
												},
												{
													id: "successful",
													label: "3. Successful",
													cls: "border-emerald-600 bg-emerald-600 text-white"
												},
												{
													id: "failed",
													label: "3. Failed",
													cls: "border-red-600 bg-red-600 text-white"
												},
												{
													id: "rejected",
													label: "3. Rejected",
													cls: "border-red-700 bg-red-700 text-white"
												}
											].map((opt) => {
												const active = stageDraft === opt.id;
												return /* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: () => setStageDraft(opt.id),
													className: `rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${active ? opt.cls : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`,
													children: opt.label
												}, opt.id);
											})
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
											className: "space-y-1",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-semibold text-slate-700",
												children: "Tracking ID"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												value: trackingDraft,
												onChange: (e) => setTrackingDraft(e.target.value),
												placeholder: "e.g. NIMC-TRK-123456",
												className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
											className: "space-y-1",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-semibold text-slate-700",
												children: "Result Note (Shown to Customer)"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												value: noteDraft,
												onChange: (e) => setNoteDraft(e.target.value),
												placeholder: "Optional status message or instructions…",
												className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
											})]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "block font-semibold text-slate-700",
												children: "Upload Result Slip / PDF (Optional — PDF, JPG, PNG, etc.)"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
													ref: resultInputRef,
													type: "file",
													accept: ".pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.heic,.heif,application/pdf,image/*",
													onChange: (e) => void handleResultFileChange(e),
													className: "text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white max-w-full"
												}), resultFileDraft && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
													className: "inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx(Upload, { className: "w-3.5 h-3.5" }),
														resultFileDraft.fileName,
														" (",
														formatBytes(resultFileDraft.sizeBytes),
														")"
													]
												})]
											}),
											selected.hasResultFile && !resultFileDraft && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex flex-wrap items-center gap-3 pt-1",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
														className: "inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-3.5 h-3.5" }),
															"Current result: ",
															selected.resultFileName
														]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														onClick: () => void handlePreviewFile("result", `/api/admin/nin-modifications/${encodeURIComponent(selected.reference)}/result-file`, selected.resultFileName || "result.pdf", "Result Document"),
														className: "inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D5C2F] hover:underline",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx(Eye, { className: "w-3.5 h-3.5" }), " Preview"]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														onClick: () => void handleDownload(`/api/admin/nin-modifications/${encodeURIComponent(selected.reference)}/result-file`, selected.resultFileName || "result.pdf"),
														className: "inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D5C2F] hover:underline",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), " Download"]
													})
												]
											})
										]
									}),
									(stageDraft === "failed" || stageDraft === "rejected") && (selected.isRefunded ? /* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800",
										children: "Refund already issued and recorded permanently. A second refund is disabled."
									}) : /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 cursor-pointer",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "checkbox",
											checked: refundDraft,
											onChange: (e) => setRefundDraft(e.target.checked),
											className: "mt-0.5 h-4 w-4 accent-[#0D5C2F]"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "text-xs font-medium text-amber-900",
											children: [
												"Automatically refund ",
												formatNinModPrice(selected.amountChargedKobo),
												" back to the customer's wallet"
											]
										})]
									})),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex justify-between gap-2 pt-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											disabled: savingUpdate,
											onClick: () => void handleDeleteRequest(selected.reference),
											className: "inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Trash2, { className: "w-3.5 h-3.5" }), " Delete Request"]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex gap-2",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: closeModal,
												className: "rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50",
												children: "Cancel"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "submit",
												disabled: savingUpdate,
												className: "rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-5 py-2 text-xs font-semibold text-white disabled:opacity-60",
												children: savingUpdate ? "Saving…" : "Save Update"
											})]
										})]
									})
								]
							})
						] }) : null
					})]
				})
			})
		]
	});
};
// src/pages/AdminConsole.tsx
var MAPPABLE_OPERATIONS = [
	{
		key: "hubbu.balance",
		label: "Hubbu Wallet Balance (GET)",
		hint: "e.g. /balance"
	},
	{
		key: "nin.verify",
		label: "NIN Verification",
		hint: "e.g. /nin/verify"
	},
	{
		key: "nin.validation",
		label: "NIN Validation",
		hint: "e.g. /nin/validation"
	},
	{
		key: "nin.info_match",
		label: "NIN Information Match",
		hint: "e.g. /nin/match"
	},
	{
		key: "nin.modification",
		label: "NIN Modification Request",
		hint: "e.g. /nin/modification"
	},
	{
		key: "nin.personalisation",
		label: "NIN Personalisation",
		hint: "e.g. /nin/personalisation"
	},
	{
		key: "ipe.clearance",
		label: "IPE Clearance",
		hint: "e.g. /ipe/clearance"
	},
	{
		key: "bvn.verify",
		label: "BVN Verification",
		hint: "e.g. /bvn/verify"
	},
	{
		key: "bvn.retrieval",
		label: "BVN Retrieval",
		hint: "e.g. /bvn/retrieval"
	},
	{
		key: "bvn.info_match",
		label: "BVN Information Match",
		hint: "e.g. /bvn/match"
	},
	{
		key: "bvn.modification",
		label: "BVN Modification Request",
		hint: "e.g. /bvn/modification"
	},
	{
		key: "cac.verify",
		label: "CAC Business Verification",
		hint: "e.g. /cac/verify"
	},
	{
		key: "slips.download",
		label: "Slips Download (GET)",
		hint: "e.g. /slips/download"
	}
];
var AdminConsole = ({ user, onRefreshPublicServices, onSwitchToCustomer, onLogout, registerBackHandler }) => {
	const [tab, setTab] = import_react.useState("overview");
	const [ninModInitialSubTab, setNinModInitialSubTab] = import_react.useState("orders");
	const [tabHistory, setTabHistory] = import_react.useState([]);
	const [mobileNavOpen, setMobileNavOpen] = import_react.useState(false);
	const [feedback, setFeedbackState] = import_react.useState(null);
	const setFeedback = import_react.useCallback((next) => {
		setFeedbackState(next);
		if (next) showToast({
			kind: next.kind,
			text: next.text
		});
	}, []);
	const navigateTab = import_react.useCallback((next) => {
		setTab((prev) => {
			if (prev === next) return prev;
			setTabHistory((hist) => [...hist.slice(-15), prev]);
			return next;
		});
	}, []);
	const [overview, setOverview] = import_react.useState({
		totalCustomers: 0,
		activeCustomers: 0,
		suspendedCustomers: 0,
		totalVerifications: 0,
		succeeded: 0,
		failed: 0,
		pending: 0,
		revenueKobo: 0,
		totalFundedKobo: 0,
		totalWalletLiabilityKobo: 0,
		providerEnvironment: "mock",
		providerName: "Unconfigured Provider"
	});
	const [dailySeries, setDailySeries] = import_react.useState([]);
	const [customers, setCustomers] = import_react.useState([]);
	const [customerSearch, setCustomerSearch] = import_react.useState("");
	const [customerRoleFilter, setCustomerRoleFilter] = import_react.useState("all");
	const [selectedCustomerTx, setSelectedCustomerTx] = import_react.useState(null);
	const [editingBalanceTarget, setEditingBalanceTarget] = import_react.useState(null);
	const [balanceForm, setBalanceForm] = import_react.useState({
		mode: "credit",
		amountNaira: "",
		reason: ""
	});
	const [savingBalance, setSavingBalance] = import_react.useState(false);
	const [verifications, setVerifications] = import_react.useState([]);
	const [verSearch, setVerSearch] = import_react.useState("");
	const [verCategory, setVerCategory] = import_react.useState("ALL");
	const [verStatus, setVerStatus] = import_react.useState("all");
	const [services, setServices] = import_react.useState([]);
	const [apiConfig, setApiConfig] = import_react.useState(null);
	const [apiStats, setApiStats] = import_react.useState({
		totalCalls: 0,
		errorCalls: 0
	});
	const [hubbuBalance, setHubbuBalance] = import_react.useState(null);
	const [checkingBalance, setCheckingBalance] = import_react.useState(false);
	const [routeProbeResults, setRouteProbeResults] = import_react.useState({});
	const [probingRoutes, setProbingRoutes] = import_react.useState(false);
	const [probeMessage, setProbeMessage] = import_react.useState(null);
	const [apiForm, setApiForm] = import_react.useState({
		providerName: "Hubbu",
		baseUrl: "",
		environment: "mock",
		apiSecretKey: "",
		paystackSecretKey: "",
		authHeaderType: "bearer",
		authHeaderName: "Authorization",
		endpointMappings: {},
		timeoutMs: 15e3,
		maxRetries: 1,
		paymentGatewayProvider: "paystack",
		isEnabled: true
	});
	const [financeTx, setFinanceTx] = import_react.useState([]);
	const [financePayments, setFinancePayments] = import_react.useState([]);
	const [refundForm, setRefundForm] = import_react.useState({
		verificationReference: "",
		reason: ""
	});
	const [auditLogs, setAuditLogs] = import_react.useState([]);
	const [apiLogs, setApiLogs] = import_react.useState([]);
	const [adminNotifications, setAdminNotifications] = import_react.useState([]);
	const [ninModFocusReference, setNinModFocusReference] = import_react.useState(null);
	const [ninModCounts, setNinModCounts] = import_react.useState({
		total: 0,
		pending: 0,
		processing: 0,
		successful: 0,
		failed: 0,
		rejected: 0,
		deleted: 0
	});
	const [adminMsgForm, setAdminMsgForm] = import_react.useState({
		target: "all",
		userId: "",
		title: "",
		message: "",
		type: "info"
	});
	const [sendingAdminMsg, setSendingAdminMsg] = import_react.useState(false);
	const loadOverview = import_react.useCallback(async () => {
		try {
			const data = await apiRequest("/api/admin/overview");
			setOverview(data.overview);
			setDailySeries(data.dailySeries);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load overview."
			});
		}
	}, []);
	const loadCustomers = import_react.useCallback(async (q = "", role = "all") => {
		try {
			const data = await apiRequest(`/api/admin/customers?q=${encodeURIComponent(q)}&role=${encodeURIComponent(role)}`);
			setCustomers(data.customers);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load accounts."
			});
		}
	}, []);
	const loadVerifications = import_react.useCallback(async () => {
		try {
			const params = new URLSearchParams({
				q: verSearch,
				category: verCategory,
				status: verStatus
			});
			const data = await apiRequest(`/api/admin/verifications?${params}`);
			setVerifications(data.verifications);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load verifications."
			});
		}
	}, [
		verSearch,
		verCategory,
		verStatus
	]);
	const loadServices = import_react.useCallback(async () => {
		try {
			const data = await apiRequest("/api/admin/services");
			setServices(data.services);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load services."
			});
		}
	}, []);
	const loadHubbuBalance = import_react.useCallback(async () => {
		setCheckingBalance(true);
		try {
			const res = await apiRequest("/api/admin/hubbu/balance");
			setHubbuBalance(res);
		} catch (err) {
			setHubbuBalance({
				ok: false,
				balance: null,
				currency: "NGN",
				message: err instanceof Error ? err.message : "Unable to check Hubbu balance.",
				httpStatus: null,
				checkedAt: (/* @__PURE__ */ new Date()).toISOString()
			});
		} finally {
			setCheckingBalance(false);
		}
	}, []);
	const handleResolveVerification = async (reference, action) => {
		try {
			const res = await apiRequest(`/api/admin/verifications/${encodeURIComponent(reference)}/resolve`, {
				method: "POST",
				body: JSON.stringify({ action })
			});
			setFeedback({
				kind: "success",
				text: res.message
			});
			await Promise.all([loadVerifications(), loadOverview()]);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to update verification."
			});
		}
	};
	const loadAdminNotifications = import_react.useCallback(async () => {
		try {
			const res = await apiRequest("/api/admin/notifications", { cache: "no-store" });
			setAdminNotifications(res.notifications || []);
		} catch {}
	}, []);
	const handleReviewAdminNotification = import_react.useCallback(async (notification) => {
		const reference = notification.message.match(/\b(?:NT-)?VER-[A-Z0-9-]+\b/i)?.[0] || null;
		if (!reference) {
			setFeedback({
				kind: "error",
				text: "This notification does not contain a valid request reference."
			});
			return;
		}
		setNinModFocusReference(reference);
		navigateTab("nin-mods");
	}, [navigateTab, setFeedback]);
	const handleAdminNotificationClick = import_react.useCallback(async (notification) => {
		if (notification.isRead) return;
		const isWorkOrder = /^new work order:/i.test(notification.title);
		const reference = isWorkOrder ? notification.message.match(/\b(?:NT-)?VER-[A-Z0-9-]+\b/i)?.[0] || null : null;
		const matchesNotification = (item) => item.id === notification.id || Boolean(isWorkOrder && reference && /^new work order:/i.test(item.title) && item.message.includes(reference));
		setAdminNotifications((prev) => prev.map((item) => matchesNotification(item) ? {
			...item,
			isRead: true
		} : item));
		try {
			if (isWorkOrder && reference) await apiRequest("/api/admin/notifications/work-order-reviewed", {
				method: "POST",
				body: JSON.stringify({ reference })
			});
			else await apiRequest(`/api/admin/notifications/${notification.id}/read`, { method: "POST" });
			await loadAdminNotifications();
		} catch (err) {
			await loadAdminNotifications();
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to mark notification as read."
			});
		}
	}, [loadAdminNotifications, setFeedback]);
	const handleWorkOrderActioned = import_react.useCallback(async (reference) => {
		try {
			await apiRequest("/api/admin/notifications/work-order-reviewed", {
				method: "POST",
				body: JSON.stringify({ reference })
			});
			setAdminNotifications((prev) => prev.map((n) => n.title.toLowerCase().startsWith("new work order:") && n.message.includes(reference) ? {
				...n,
				isRead: true
			} : n));
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Request was updated, but its notification could not be cleared."
			});
		}
	}, [setFeedback]);
	const handleSendAdminMessage = async (e) => {
		e.preventDefault();
		setSendingAdminMsg(true);
		try {
			const payload = {
				target: adminMsgForm.target,
				userId: adminMsgForm.target === "single" ? Number(adminMsgForm.userId) : void 0,
				title: adminMsgForm.title.trim(),
				message: adminMsgForm.message.trim(),
				type: adminMsgForm.type
			};
			const res = await apiRequest("/api/admin/notifications/send", {
				method: "POST",
				body: JSON.stringify(payload)
			});
			setAdminMsgForm((prev) => ({
				...prev,
				title: "",
				message: ""
			}));
			setFeedback({
				kind: "success",
				text: res.message
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to send message."
			});
		} finally {
			setSendingAdminMsg(false);
		}
	};
	import_react.useEffect(() => {
		loadAdminNotifications();
		const pollId = window.setInterval(() => void loadAdminNotifications(), 15e3);
		return () => window.clearInterval(pollId);
	}, [loadAdminNotifications]);
	const loadApiConfig = import_react.useCallback(async () => {
		try {
			const data = await apiRequest("/api/admin/api-config");
			setApiConfig(data.config);
			setApiStats(data.stats);
			setApiForm({
				providerName: data.config.providerName || "Hubbu",
				baseUrl: data.config.baseUrl,
				environment: data.config.configuredEnvironment,
				apiSecretKey: "",
				paystackSecretKey: "",
				authHeaderType: data.config.authHeaderType || "bearer",
				authHeaderName: data.config.authHeaderName || "Authorization",
				endpointMappings: data.config.endpointMappings || {},
				timeoutMs: data.config.timeoutMs,
				maxRetries: data.config.maxRetries,
				paymentGatewayProvider: "paystack",
				isEnabled: data.config.isEnabled
			});
			if (data.config.environment !== "mock" && data.config.hasApiKey) loadHubbuBalance();
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load API config."
			});
		}
	}, [loadHubbuBalance]);
	const loadFinance = import_react.useCallback(async () => {
		try {
			const data = await apiRequest("/api/admin/finance");
			setFinanceTx(data.transactions);
			setFinancePayments(data.payments);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load finance data."
			});
		}
	}, []);
	const loadLogs = import_react.useCallback(async () => {
		try {
			const data = await apiRequest("/api/admin/logs");
			setAuditLogs(data.auditLogs);
			setApiLogs(data.apiRequestLogs);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load logs."
			});
		}
	}, []);
	const adminPerms = import_react.useMemo(() => user.admin?.permissions || [], [user.admin?.permissions]);
	const hasPermission = import_react.useCallback((code) => adminPerms.includes(code) || code === "admins:manage" && user.admin?.roleName === "Super Admin", [adminPerms, user.admin?.roleName]);
	import_react.useEffect(() => {
		if (tab === "overview" && hasPermission("overview:read")) {
			loadOverview();
			if (hasPermission("verifications:read")) loadVerifications();
			if (hasPermission("pricing:manage")) loadServices();
		}
		if (tab === "customers" && hasPermission("customers:manage")) loadCustomers(customerSearch, customerRoleFilter);
		if (tab === "verifications" && hasPermission("verifications:read")) loadVerifications();
		if (tab === "pricing" && hasPermission("pricing:manage")) loadServices();
		if (tab === "api" && hasPermission("api_config:manage")) loadApiConfig();
		if (tab === "finance" && hasPermission("finance:manage")) loadFinance();
		if (tab === "logs" && hasPermission("audit:read")) loadLogs();
	}, [
		tab,
		hasPermission,
		loadOverview,
		loadCustomers,
		customerSearch,
		customerRoleFilter,
		loadVerifications,
		loadServices,
		loadApiConfig,
		loadFinance,
		loadLogs
	]);
	const handleToggleCustomerStatus = async (c) => {
		const nextStatus = c.accountStatus === "active" ? "suspended" : "active";
		try {
			await apiRequest(`/api/admin/customers/${c.id}/status`, {
				method: "PATCH",
				body: JSON.stringify({ status: nextStatus })
			});
			setFeedback({
				kind: "success",
				text: `Customer ${c.email} marked as ${nextStatus}.`
			});
			await loadCustomers(customerSearch, customerRoleFilter);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Status update failed."
			});
		}
	};
	const openBalanceEditor = (c) => {
		setEditingBalanceTarget(c);
		setBalanceForm({
			mode: "credit",
			amountNaira: "",
			reason: ""
		});
	};
	const handleSaveBalanceAdjust = async (e) => {
		e.preventDefault();
		if (!editingBalanceTarget) return;
		const amt = Number(balanceForm.amountNaira);
		if (!Number.isFinite(amt) || amt < 0) {
			setFeedback({
				kind: "error",
				text: "Enter a valid Naira amount."
			});
			return;
		}
		setSavingBalance(true);
		try {
			const res = await apiRequest(`/api/admin/customers/${editingBalanceTarget.id}/wallet-adjust`, {
				method: "POST",
				body: JSON.stringify({
					mode: balanceForm.mode,
					amountNaira: amt,
					reason: balanceForm.reason.trim()
				})
			});
			setFeedback({
				kind: "success",
				text: res.message
			});
			setEditingBalanceTarget(null);
			await Promise.all([loadCustomers(customerSearch, customerRoleFilter), loadOverview()]);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not update wallet balance."
			});
		} finally {
			setSavingBalance(false);
		}
	};
	const handleViewCustomerTx = async (c) => {
		try {
			const data = await apiRequest(`/api/admin/customers/${c.id}/transactions`);
			setSelectedCustomerTx({
				email: c.email,
				items: data.transactions
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not load transactions."
			});
		}
	};
	const handleUpdateService = async (svc, patch) => {
		try {
			await apiRequest(`/api/admin/services/${svc.id}`, {
				method: "PATCH",
				body: JSON.stringify(patch)
			});
			setFeedback({
				kind: "success",
				text: `${patch.isEnabled === void 0 ? "Updated" : patch.isEnabled ? "Enabled" : "Disabled"} ${svc.name}.`
			});
			await Promise.all([loadServices(), onRefreshPublicServices()]);
			return true;
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not update service."
			});
			return false;
		}
	};
	const handleSaveApiConfig = async (e) => {
		e.preventDefault();
		try {
			const cleanedMappings = {};
			for (const [op, entry] of Object.entries(apiForm.endpointMappings)) {
				const trimmedPath = (entry?.path || "").trim();
				if (trimmedPath) cleanedMappings[op] = {
					path: trimmedPath,
					method: entry.method === "GET" ? "GET" : "POST",
					...entry.fieldMap ? { fieldMap: entry.fieldMap } : {}
				};
			}
			const res = await apiRequest("/api/admin/api-config", {
				method: "PUT",
				body: JSON.stringify({
					...apiForm,
					endpointMappings: cleanedMappings
				})
			});
			setFeedback({
				kind: "success",
				text: res.message
			});
			await Promise.all([loadApiConfig(), onRefreshPublicServices()]);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Failed to save API configuration."
			});
		}
	};
	const handleRunHealthCheck = async () => {
		try {
			const res = await apiRequest("/api/admin/api-config/health-check", { method: "POST" });
			setFeedback({
				kind: "success",
				text: `Health check (${res.health.status}): ${res.health.message}`
			});
			await loadApiConfig();
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Health check failed."
			});
		}
	};
	const handleProbeRoutes = async () => {
		setProbingRoutes(true);
		setProbeMessage(null);
		try {
			const cleanedMappings = {};
			for (const [op, entry] of Object.entries(apiForm.endpointMappings)) {
				const trimmedPath = (entry?.path || "").trim();
				if (trimmedPath.startsWith("/")) cleanedMappings[op] = {
					path: trimmedPath,
					method: entry.method === "GET" ? "GET" : "POST"
				};
			}
			const res = await apiRequest("/api/admin/api-config/probe-routes", {
				method: "POST",
				body: JSON.stringify({ endpointMappings: cleanedMappings })
			});
			setRouteProbeResults(res.results || {});
			const entries = Object.values(res.results || {});
			const missingCount = entries.filter((r) => r.state === "not_found").length;
			const errCount = entries.filter((r) => r.state === "error").length;
			const reachableCount = entries.filter((r) => r.state === "reachable").length;
			if (missingCount > 0 || errCount > 0) setProbeMessage({
				kind: "warning",
				text: `Checked ${entries.length} paths: ${reachableCount} reachable, ${missingCount} returned 404 Not Found, ${errCount} error(s). Copy exact paths from hubbu.com.ng/developer-api for any missing or failing rows.`
			});
			else setProbeMessage({
				kind: "success",
				text: `All ${reachableCount} checked path(s) responded on the provider host (no customer data or API key sent).`
			});
		} catch (err) {
			setProbeMessage({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to check mapped paths right now."
			});
		} finally {
			setProbingRoutes(false);
		}
	};
	const handleRefund = async (e) => {
		e.preventDefault();
		try {
			await apiRequest("/api/admin/finance/refund", {
				method: "POST",
				body: JSON.stringify(refundForm)
			});
			setRefundForm({
				verificationReference: "",
				reason: ""
			});
			setFeedback({
				kind: "success",
				text: "Refund issued atomically to customer wallet."
			});
			await loadFinance();
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Refund failed."
			});
		}
	};
	const handleBack = import_react.useCallback(() => {
		if (mobileNavOpen) {
			setMobileNavOpen(false);
			return true;
		}
		if (editingBalanceTarget) {
			setEditingBalanceTarget(null);
			return true;
		}
		if (selectedCustomerTx) {
			setSelectedCustomerTx(null);
			return true;
		}
		if (tabHistory.length > 0) {
			const prev = tabHistory[tabHistory.length - 1];
			setTabHistory((h) => h.slice(0, -1));
			setTab(prev);
			return true;
		}
		if (tab !== "overview") {
			setTab("overview");
			return true;
		}
		return false;
	}, [
		mobileNavOpen,
		editingBalanceTarget,
		selectedCustomerTx,
		tabHistory,
		tab
	]);
	import_react.useEffect(() => {
		if (!registerBackHandler) return;
		registerBackHandler(handleBack);
		return () => registerBackHandler(null);
	}, [registerBackHandler, handleBack]);
	const handleExportCsv = async () => {
		try {
			await downloadAuthenticatedFile("/api/admin/finance/export.csv", "verifyplus-financial-report.csv");
			setFeedback({
				kind: "success",
				text: "Financial CSV report downloaded."
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Export failed."
			});
		}
	};
	const navItems = [
		{
			id: "overview",
			label: "Overview",
			permission: "overview:read",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(ChartColumn, { className: "w-4 h-4" })
		},
		{
			id: "customers",
			label: "Accounts & Balances",
			permission: "customers:manage",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(Users, { className: "w-4 h-4" })
		},
		{
			id: "verifications",
			label: "Verifications",
			permission: "verifications:read",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(FileSearch, { className: "w-4 h-4" })
		},
		{
			id: "nin-mods",
			label: "NIN Modifications",
			permission: "verifications:read",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(ClipboardList, { className: "w-4 h-4" })
		},
		{
			id: "pricing",
			label: "Services & Pricing",
			permission: "pricing:manage",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(SlidersHorizontal, { className: "w-4 h-4" })
		},
		{
			id: "api",
			label: "API Management",
			permission: "api_config:manage",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(KeyRound, { className: "w-4 h-4" })
		},
		{
			id: "megadata4u",
			label: "Virtual Purchases",
			permission: "api_config:manage",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(Activity, { className: "w-4 h-4" })
		},
		{
			id: "optimizer",
			label: "Site Optimizer",
			permission: "api_config:manage",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(Gauge, { className: "w-4 h-4" })
		},
		{
			id: "theme",
			label: "Theme & Brand",
			permission: "api_config:manage",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(Palette, { className: "w-4 h-4" })
		},
		{
			id: "finance",
			label: "Finance & Reports",
			permission: "finance:manage",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(Wallet, { className: "w-4 h-4" })
		},
		{
			id: "logs",
			label: "Audit & API Logs",
			permission: "audit:read",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(Activity, { className: "w-4 h-4" })
		},
		{
			id: "admins",
			label: "Admins & Roles",
			permission: "admins:manage",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(UserCog, { className: "w-4 h-4" })
		}
	].filter((item) => hasPermission(item.permission));
	import_react.useEffect(() => {
		if (navItems.length > 0 && !navItems.some((n) => n.id === tab)) setTab(navItems[0].id);
	}, [navItems, tab]);
	const Sidebar = /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "flex flex-col h-full bg-[#083D1F] text-white",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "h-16 px-5 flex items-center justify-between border-b border-white/10",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(BrandMark, { tone: "dark" }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: () => setMobileNavOpen(false),
					className: "lg:hidden p-1 text-emerald-200",
					children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-5 h-5" })
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "px-5 py-4 border-b border-white/10",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "text-xs text-emerald-300 font-medium",
					children: user.admin?.roleName || "Administrator"
				}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "mt-0.5 text-sm font-medium text-white truncate",
					children: user.fullName
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("nav", {
				className: "flex-1 p-3 space-y-1 overflow-y-auto",
				children: [navItems.map((item) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: () => {
						navigateTab(item.id);
						setMobileNavOpen(false);
					},
					className: `w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${tab === item.id ? "bg-white/15 text-white" : "text-emerald-100/85 hover:bg-white/10 hover:text-white"}`,
					children: [item.icon, /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: item.label })]
				}, item.id)), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: onSwitchToCustomer,
					className: "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-emerald-100 hover:bg-white/10 mt-3 pt-3 border-t border-white/10 text-left",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, { className: "w-4 h-4 text-emerald-300" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Customer View" })]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "p-4 border-t border-white/10",
				children: /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: onLogout,
					className: "w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-white/15 text-xs font-medium text-emerald-100 hover:text-white hover:bg-white/10",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(LogOut, { className: "w-3.5 h-3.5" }), "Sign Out"]
				})
			})
		]
	});
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "min-h-screen bg-[#F3F6F4] flex",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsx("aside", {
				className: "hidden lg:block w-64 shrink-0 sticky top-0 h-screen",
				children: Sidebar
			}),
			mobileNavOpen && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "fixed inset-0 z-50 lg:hidden flex",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "w-72 max-w-[85vw] h-full shadow-2xl",
					children: Sidebar
				}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: () => setMobileNavOpen(false),
					className: "flex-1 bg-slate-950/60",
					"aria-label": "Close menu"
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex-1 min-w-0 flex flex-col",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("header", {
					className: "sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2.5",
						children: [tab !== "overview" ? /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: handleBack,
							"aria-label": "Go back",
							className: "inline-flex items-center gap-1 px-2.5 py-2 -ml-2 rounded-lg text-xs font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] min-h-[40px]",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-4 h-4" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "hidden sm:inline",
								children: "Back"
							})]
						}) : /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => setMobileNavOpen(true),
							className: "lg:hidden p-2 -ml-2 text-slate-600",
							"aria-label": "Open menu",
							children: /* @__PURE__ */ import_jsx_runtime.jsx(Menu, { className: "w-5 h-5" })
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("h1", {
							className: "font-display text-lg font-bold text-[#083D1F]",
							children: ["Admin · ", navItems.find((n) => n.id === tab)?.label]
						})]
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-3 shrink-0",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(NotificationBellMenu, {
							serverNotifications: adminNotifications,
							onReviewWorkOrder: handleReviewAdminNotification,
							onNotificationClick: handleAdminNotificationClick,
							onRefreshServer: loadAdminNotifications,
							footerLabel: "Manage Low-Balance Alerts",
							onFooterClick: () => navigateTab("megadata4u")
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
							className: "hidden sm:inline text-xs font-mono text-slate-600 whitespace-nowrap",
							children: ["Mode: ", overview.providerEnvironment.toUpperCase()]
						})]
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("main", {
					className: "flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6",
					children: [
						tab === "megadata4u" && hasPermission("api_config:manage") && /* @__PURE__ */ import_jsx_runtime.jsx(Megadata4uAdminPanel, {}),
						tab === "optimizer" && hasPermission("api_config:manage") && /* @__PURE__ */ import_jsx_runtime.jsx(SiteOptimizerPanel, {}),
						tab === "theme" && hasPermission("api_config:manage") && /* @__PURE__ */ import_jsx_runtime.jsx(AdminThemePanel, {}),
						tab === "nin-mods" && hasPermission("verifications:read") && /* @__PURE__ */ import_jsx_runtime.jsx(AdminNinModificationsPanel, {
							canManagePricing: hasPermission("pricing:manage"),
							initialSubTab: ninModInitialSubTab,
							focusReference: ninModFocusReference,
							onFocusHandled: () => setNinModFocusReference(null),
							onRequestActioned: handleWorkOrderActioned,
							onCountsChange: setNinModCounts,
							onPricingSaved: async () => {
								await Promise.all([loadServices(), onRefreshPublicServices()]);
							}
						}),
						tab === "admins" && hasPermission("admins:manage") && /* @__PURE__ */ import_jsx_runtime.jsx(AdminTeamPanel, {
							currentUserId: user.id,
							currentUserPermissions: user.admin?.roleName === "Super Admin" && !adminPerms.includes("admins:manage") ? [...adminPerms, "admins:manage"] : adminPerms
						}),
						tab === "overview" && hasPermission("overview:read") && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-6",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "grid grid-cols-1 sm:grid-cols-3 gap-4",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-xl bg-[#083D1F] text-white p-4",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs text-slate-400",
													children: "Verification Revenue"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-semibold tabular-nums",
													children: formatNaira(overview.revenueKobo)
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1 text-xs text-slate-400",
													children: "Verified checks settled"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-xl bg-white border border-slate-200 p-4",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs text-slate-500",
													children: "Registered Customers"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-semibold text-[#083D1F] tabular-nums",
													children: overview.totalCustomers
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
													className: "mt-1 text-xs text-slate-500",
													children: [
														overview.activeCustomers,
														" active · ",
														overview.suspendedCustomers,
														" suspended"
													]
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-xl bg-white border border-slate-200 p-4",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs text-slate-500",
													children: "Verified Wallet Funding"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums",
													children: formatNaira(overview.totalFundedKobo)
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
													className: "mt-1 text-xs text-slate-500",
													children: ["Liability: ", formatNaira(overview.totalWalletLiabilityKobo)]
												})
											]
										})
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "grid grid-cols-2 lg:grid-cols-5 gap-3",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => {
												setVerStatus("all");
												navigateTab("verifications");
											},
											className: "rounded-xl bg-white border border-slate-200 hover:border-[#0D5C2F] hover:shadow-sm p-4 text-left transition-all",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs font-medium text-slate-500",
													children: "Total Verifications"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-semibold text-[#083D1F] tabular-nums",
													children: overview.totalVerifications
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1 text-[11px] font-semibold text-[#0D5C2F]",
													children: "View all →"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => {
												setVerStatus("pending");
												navigateTab("verifications");
											},
											className: "rounded-xl bg-white border border-slate-200 hover:border-amber-500 hover:shadow-sm p-4 text-left transition-all",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs font-medium text-slate-500",
													children: "Pending Verifications"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-semibold text-amber-700 tabular-nums",
													children: overview.pending
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1 text-[11px] font-semibold text-amber-700",
													children: "Review & approve →"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => {
												setVerStatus("succeeded");
												navigateTab("verifications");
											},
											className: "rounded-xl bg-white border border-slate-200 hover:border-emerald-600 hover:shadow-sm p-4 text-left transition-all",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs font-medium text-slate-500",
													children: "Successful Verifications"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums",
													children: overview.succeeded
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1 text-[11px] font-semibold text-emerald-700",
													children: "View passed →"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => {
												setVerStatus("failed");
												navigateTab("verifications");
											},
											className: "rounded-xl bg-white border border-slate-200 hover:border-red-400 hover:shadow-sm p-4 text-left transition-all",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs font-medium text-slate-500",
													children: "Failed Verifications"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-semibold text-red-700 tabular-nums",
													children: overview.failed
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1 text-[11px] font-semibold text-red-700",
													children: "View failed →"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "col-span-2 lg:col-span-1 rounded-xl bg-white border border-slate-200 hover:border-violet-500 hover:shadow-sm p-4 text-left transition-all",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
													type: "button",
													onClick: () => navigateTab("nin-mods"),
													className: "block w-full text-left",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "text-xs font-medium text-slate-500",
														children: "NIN Modification Requests"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "mt-1.5 font-mono text-2xl font-semibold text-violet-700 tabular-nums",
														children: ninModCounts.total
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "mt-3 grid grid-cols-3 gap-2",
													children: [
														{
															key: "pending",
															label: "Pending",
															value: ninModCounts.pending,
															tone: "text-amber-700",
															border: "hover:border-amber-400"
														},
														{
															key: "processing",
															label: "Processing",
															value: ninModCounts.processing,
															tone: "text-sky-700",
															border: "hover:border-sky-400"
														},
														{
															key: "successful",
															label: "Successful",
															value: ninModCounts.successful,
															tone: "text-emerald-700",
															border: "hover:border-emerald-400"
														},
														{
															key: "failed",
															label: "Failed",
															value: ninModCounts.failed,
															tone: "text-red-700",
															border: "hover:border-red-400"
														},
														{
															key: "rejected",
															label: "Rejected",
															value: ninModCounts.rejected,
															tone: "text-rose-700",
															border: "hover:border-rose-400"
														},
														{
															key: "deleted",
															label: "Deleted",
															value: ninModCounts.deleted,
															tone: "text-slate-600",
															border: "hover:border-slate-400"
														}
													].map((item) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														onClick: (event) => {
															event.stopPropagation();
															navigateTab("nin-mods");
														},
														className: `min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-left transition-colors ${item.border}`,
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "block break-words text-[10px] leading-tight font-semibold text-slate-500",
															children: item.label
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: `mt-0.5 block font-mono text-lg font-bold tabular-nums ${item.tone}`,
															children: item.value
														})]
													}, item.key))
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1 text-[11px] font-semibold text-violet-700",
													children: "Tap a status to open the modification workspace →"
												})
											]
										})
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
									className: "space-y-3",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-end justify-between gap-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
											className: "font-display text-base font-bold text-[#083D1F]",
											children: "Admin Workspace"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "mt-1 text-xs text-slate-500",
											children: "Open any service, request queue, account, or management tool directly from this grid."
										})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "text-[11px] font-medium text-slate-500",
											children: [navItems.length, " accessible sections"]
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3",
										children: navItems.filter((item) => item.id !== "overview").map((item) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => navigateTab(item.id),
											className: "group min-h-[108px] rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-700 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-700/30",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-[#0D5C2F] group-hover:bg-[#083D1F] group-hover:text-white",
													children: item.icon
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
													className: "flex items-center justify-between gap-2 text-sm font-semibold text-slate-900",
													children: [item.label, item.id === "nin-mods" && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
														title: `${ninModCounts.pending} pending modification requests`,
														className: "inline-flex min-w-6 items-center justify-center rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-800",
														children: ninModCounts.pending
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "mt-1 block text-[11px] text-slate-500",
													children: "Open workspace →"
												})
											]
										}, item.id))
									})]
								}),
								hasPermission("verifications:read") && /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
									className: "rounded-xl border border-slate-200 bg-white overflow-hidden",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
											className: "font-display text-base font-bold text-[#083D1F]",
											children: "Recent Service Requests"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "mt-1 text-xs text-slate-500",
											children: "Review and resolve verification requests without leaving the overview."
										})] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => navigateTab("verifications"),
											className: "rounded-lg border border-emerald-800 px-3 py-2 text-xs font-semibold text-[#083D1F] hover:bg-emerald-50",
											children: "View all requests"
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "overflow-x-auto",
										children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
											className: "w-full text-left text-xs",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", {
												className: "bg-slate-50 text-slate-500",
												children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("th", {
														className: "px-4 py-3 font-semibold",
														children: "Request / Customer"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("th", {
														className: "px-4 py-3 font-semibold",
														children: "Service"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("th", {
														className: "px-4 py-3 font-semibold",
														children: "Status"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("th", {
														className: "px-4 py-3 text-right font-semibold",
														children: "Fee"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("th", {
														className: "px-4 py-3 text-right font-semibold",
														children: "Action"
													})
												] })
											}), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
												className: "divide-y divide-slate-100",
												children: verifications.filter((v) => !/modification|dob gap|attestation/i.test(`${v.serviceCode || ""} ${v.serviceName || ""}`)).slice(0, 8).length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
													colSpan: 5,
													className: "px-4 py-8 text-center text-slate-500",
													children: "No non-modification service requests found yet."
												}) }) : verifications.filter((v) => !/modification|dob gap|attestation/i.test(`${v.serviceCode || ""} ${v.serviceName || ""}`)).slice(0, 8).map((v) => {
													const isPending = v.status === "pending" || v.status === "processing" || v.status === "needs_reconciliation";
													return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
														className: "hover:bg-slate-50",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
																className: "px-4 py-3",
																children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
																	className: "font-mono font-semibold text-slate-800",
																	children: v.reference
																}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
																	className: "mt-1 text-slate-500",
																	children: v.customerEmail
																})]
															}),
															/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
																className: "px-4 py-3",
																children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
																	className: "font-semibold text-slate-900",
																	children: v.serviceName
																}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
																	className: "mt-1 font-mono text-[10px] text-slate-500",
																	children: v.maskedIdentifier
																})]
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "px-4 py-3",
																children: /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: v.status })
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "px-4 py-3 text-right font-mono font-semibold whitespace-nowrap",
																children: formatNaira(v.amountChargedKobo)
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "px-4 py-3 text-right whitespace-nowrap",
																children: isPending ? /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																	className: "inline-flex gap-1.5",
																	children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																		type: "button",
																		onClick: () => void handleResolveVerification(v.reference, "approve"),
																		className: "rounded-md bg-[#0D5C2F] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#083D1F]",
																		children: "Approve"
																	}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																		type: "button",
																		onClick: () => void handleResolveVerification(v.reference, "fail"),
																		className: "rounded-md border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100",
																		children: "Fail"
																	})]
																}) : /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																	className: "text-[11px] text-slate-400",
																	children: "Settled"
																})
															})
														]
													}, v.reference);
												})
											})]
										})
									})]
								}),
								hasPermission("verifications:read") && /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
									className: "space-y-3",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
										className: "font-display text-base font-bold text-[#083D1F]",
										children: "NIN Modification Requests"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "mt-1 text-xs text-slate-500",
										children: "Review, update status, upload result files, and manage modification requests from the overview."
									})] }), /* @__PURE__ */ import_jsx_runtime.jsx(AdminNinModificationsPanel, {
										canManagePricing: hasPermission("pricing:manage"),
										initialSubTab: "orders",
										focusReference: ninModFocusReference,
										onFocusHandled: () => setNinModFocusReference(null),
										onRequestActioned: handleWorkOrderActioned,
										onCountsChange: setNinModCounts,
										onPricingSaved: async () => {
											await Promise.all([loadServices(), onRefreshPublicServices()]);
										}
									})]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "rounded-xl bg-white border border-slate-200 p-6",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
										className: "font-display text-base font-semibold text-[#083D1F]",
										children: "Daily Verification Activity (Last 14 Days)"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "h-72 mt-4",
										children: dailySeries.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "h-full flex items-center justify-center text-sm text-slate-500",
											children: "Activity chart populates once verification requests are processed."
										}) : /* @__PURE__ */ import_jsx_runtime.jsx(ResponsiveContainer, {
											width: "100%",
											height: "100%",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs(AreaChart, {
												data: dailySeries,
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx(CartesianGrid, {
														strokeDasharray: "3 3",
														stroke: "#E2E8F0"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx(XAxis, {
														dataKey: "day",
														tick: {
															fontSize: 11,
															fill: "#64748B"
														}
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx(YAxis, {
														allowDecimals: false,
														tick: {
															fontSize: 11,
															fill: "#64748B"
														}
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx(Tooltip, {}),
													/* @__PURE__ */ import_jsx_runtime.jsx(Area, {
														type: "monotone",
														dataKey: "total",
														name: "Total Requests",
														stroke: "#083D1F",
														fill: "#083D1F",
														fillOpacity: .08
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx(Area, {
														type: "monotone",
														dataKey: "succeeded",
														name: "Succeeded",
														stroke: "#059669",
														fill: "#059669",
														fillOpacity: .18
													})
												]
											})
										})
									})]
								})
							]
						}),
						tab === "customers" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-4",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center justify-between gap-3",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "relative flex-1 min-w-[220px] max-w-sm",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(Search, { className: "w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" }), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											value: customerSearch,
											onChange: (e) => setCustomerSearch(e.target.value),
											placeholder: "Search name, email, or phone…",
											className: "w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "flex items-center gap-1 p-1 rounded-lg bg-slate-200/80 text-xs font-semibold",
										children: [
											{
												id: "all",
												label: "All Accounts"
											},
											{
												id: "customer",
												label: "Customers"
											},
											{
												id: "admin",
												label: "Admins"
											}
										].map((opt) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => setCustomerRoleFilter(opt.id),
											className: `px-3 py-1.5 rounded-md transition-colors ${customerRoleFilter === opt.id ? "bg-white text-[#083D1F] shadow-sm" : "text-slate-600 hover:text-[#083D1F]"}`,
											children: opt.label
										}, opt.id))
									})]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "rounded-xl bg-white border border-slate-200 overflow-x-auto",
									children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
										className: "w-full text-left border-collapse text-sm",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
											className: "border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("th", {
													className: "py-3 px-4",
													children: "Account Holder"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", {
													className: "py-3 px-4",
													children: "Role"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", {
													className: "py-3 px-4",
													children: "Status"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", {
													className: "py-3 px-4 text-right",
													children: "Coin / Wallet Balance"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", {
													className: "py-3 px-4 text-right",
													children: "Total Spent"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("th", {
													className: "py-3 px-4 text-right",
													children: "Actions"
												})
											]
										}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
											className: "divide-y divide-slate-100",
											children: customers.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
												colSpan: 6,
												className: "py-8 text-center text-slate-500",
												children: "No matching accounts found."
											}) }) : customers.map((c) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
												className: "hover:bg-slate-50",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
														className: "py-3 px-4",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "font-medium text-slate-900",
															children: c.fullName
														}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
															className: "text-xs text-slate-500",
															children: [c.email, c.phone ? ` · ${c.phone}` : ""]
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4",
														children: /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: `inline-block text-[11px] font-semibold uppercase tracking-wide ${c.accountRole === "admin" ? "text-[#0D5C2F]" : "text-slate-600"}`,
															children: c.accountRole === "admin" ? "Admin" : "Customer"
														})
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4",
														children: /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: c.accountStatus })
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4 text-right font-mono text-sm font-semibold text-[#083D1F] tabular-nums",
														children: formatNaira(c.balanceKobo)
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums",
														children: formatNaira(c.totalSpentKobo)
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
														className: "py-3 px-4 text-right whitespace-nowrap space-x-2",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																type: "button",
																onClick: () => openBalanceEditor(c),
																className: "inline-flex items-center px-2.5 py-1 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] text-white text-xs font-semibold",
																children: "Edit Balance"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																type: "button",
																onClick: () => handleViewCustomerTx(c),
																className: "text-xs font-medium text-slate-700 hover:underline",
																children: "History"
															}),
															c.accountRole !== "admin" && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																type: "button",
																onClick: () => handleToggleCustomerStatus(c),
																className: `text-xs font-medium hover:underline ${c.accountStatus === "active" ? "text-red-700" : "text-emerald-700"}`,
																children: c.accountStatus === "active" ? "Suspend" : "Activate"
															})
														]
													})
												]
											}, c.id))
										})]
									})
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
									onSubmit: handleSendAdminMessage,
									className: "rounded-xl bg-white border border-slate-200 p-5 space-y-3.5",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
											className: "font-display text-sm font-bold text-[#083D1F]",
											children: "Send Message to Customer Bell"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "text-xs text-slate-500 mt-0.5",
											children: "Messages sent here appear directly inside customers' Notification Bell alongside deposit notifications."
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "grid grid-cols-1 sm:grid-cols-3 gap-3",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "space-y-1 text-xs",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-semibold text-slate-700",
														children: "Recipient"
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
														value: adminMsgForm.target,
														onChange: (e) => setAdminMsgForm((p) => ({
															...p,
															target: e.target.value
														})),
														className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "all",
															children: "All Customers"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "single",
															children: "Single Customer"
														})]
													})]
												}),
												adminMsgForm.target === "single" ? /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "space-y-1 text-xs",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-semibold text-slate-700",
														children: "Select Customer"
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
														required: true,
														value: adminMsgForm.userId,
														onChange: (e) => setAdminMsgForm((p) => ({
															...p,
															userId: e.target.value
														})),
														className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "",
															children: "Choose account…"
														}), customers.filter((c) => c.accountRole === "customer").map((c) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", {
															value: String(c.id),
															children: [
																c.fullName,
																" (",
																c.email,
																")"
															]
														}, c.id))]
													})]
												}) : /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "space-y-1 text-xs",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-semibold text-slate-700",
														children: "Notice Style"
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
														value: adminMsgForm.type,
														onChange: (e) => setAdminMsgForm((p) => ({
															...p,
															type: e.target.value
														})),
														className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "info",
																children: "Announcement (Info)"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "success",
																children: "Good News (Success)"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "warning",
																children: "Important (Warning)"
															})
														]
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "space-y-1 text-xs",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-semibold text-slate-700",
														children: "Title"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "text",
														required: true,
														minLength: 2,
														maxLength: 100,
														placeholder: "e.g. Weekend Maintenance Notice",
														value: adminMsgForm.title,
														onChange: (e) => setAdminMsgForm((p) => ({
															...p,
															title: e.target.value
														})),
														className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
													})]
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
											className: "block space-y-1 text-xs",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-semibold text-slate-700",
												children: "Message"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("textarea", {
												required: true,
												minLength: 4,
												maxLength: 600,
												rows: 2,
												placeholder: "Write the message customers should see when they open their notification bell…",
												value: adminMsgForm.message,
												onChange: (e) => setAdminMsgForm((p) => ({
													...p,
													message: e.target.value
												})),
												className: "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("div", { children: /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "submit",
											disabled: sendingAdminMsg,
											className: "rounded-lg bg-[#0D5C2F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#083D1F] disabled:opacity-60",
											children: sendingAdminMsg ? "Sending…" : "Send Message"
										}) })
									]
								}),
								editingBalanceTarget && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4",
									children: /* @__PURE__ */ import_jsx_runtime.jsxs("form", {
										onSubmit: handleSaveBalanceAdjust,
										className: "w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "bg-[#083D1F] px-5 py-4 text-white flex items-center justify-between",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
												className: "font-display text-base font-bold",
												children: "Edit Wallet Balance"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "text-xs text-emerald-200 truncate",
												children: editingBalanceTarget.email
											})] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => setEditingBalanceTarget(null),
												"aria-label": "Close",
												className: "p-1 text-emerald-100 hover:text-white",
												children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-4 h-4" })
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "p-5 space-y-4",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "rounded-xl bg-[#EEF6F1] border border-[#C6E0D0] px-4 py-3 flex items-center justify-between",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "text-xs font-medium text-[#083D1F]",
														children: "Current Balance"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-mono text-lg font-bold text-[#0D5C2F] tabular-nums",
														children: formatNaira(editingBalanceTarget.balanceKobo)
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1.5",
													children: "Action"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "grid grid-cols-3 gap-2",
													children: [
														{
															id: "credit",
															label: "Add (+)"
														},
														{
															id: "debit",
															label: "Deduct (−)"
														},
														{
															id: "set",
															label: "Set Exact"
														}
													].map((m) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => setBalanceForm((p) => ({
															...p,
															mode: m.id
														})),
														className: `py-2 rounded-lg text-xs font-semibold border transition-colors ${balanceForm.mode === m.id ? "bg-[#0D5C2F] text-white border-[#0D5C2F]" : "bg-white text-slate-700 border-slate-300 hover:border-[#0D5C2F]"}`,
														children: m.label
													}, m.id))
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: balanceForm.mode === "set" ? "New Exact Balance (₦)" : "Amount (₦)"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "number",
													required: true,
													min: 0,
													max: 5e7,
													step: "0.01",
													placeholder: "e.g. 5000",
													value: balanceForm.amountNaira,
													onChange: (e) => setBalanceForm((p) => ({
														...p,
														amountNaira: e.target.value
													})),
													className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Reason (Saved in Audit Log)"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													minLength: 3,
													maxLength: 200,
													placeholder: "e.g. Manual bank transfer credit",
													value: balanceForm.reason,
													onChange: (e) => setBalanceForm((p) => ({
														...p,
														reason: e.target.value
													})),
													className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D5C2F] focus:outline-none"
												})] }),
												balanceForm.amountNaira !== "" && Number.isFinite(Number(balanceForm.amountNaira)) && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
													className: "text-xs text-slate-600",
													children: [
														"New balance preview:",
														" ",
														/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "font-mono font-bold text-[#083D1F] tabular-nums",
															children: formatNaira(balanceForm.mode === "credit" ? editingBalanceTarget.balanceKobo + Math.round(Number(balanceForm.amountNaira) * 100) : balanceForm.mode === "debit" ? Math.max(0, editingBalanceTarget.balanceKobo - Math.round(Number(balanceForm.amountNaira) * 100)) : Math.round(Number(balanceForm.amountNaira) * 100))
														})
													]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex justify-end gap-2 pt-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => setEditingBalanceTarget(null),
														className: "px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50",
														children: "Cancel"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "submit",
														disabled: savingBalance,
														className: "px-5 py-2 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-xs font-semibold text-white",
														children: savingBalance ? "Saving…" : "Update Balance"
													})]
												})
											]
										})]
									})
								}),
								selectedCustomerTx && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "rounded-xl bg-white border border-slate-200 p-5",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center justify-between mb-3",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h3", {
											className: "font-display text-sm font-semibold",
											children: ["Transactions · ", selectedCustomerTx.email]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => setSelectedCustomerTx(null),
											className: "text-xs text-slate-500 hover:text-slate-900",
											children: "Close"
										})]
									}), selectedCustomerTx.items.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "text-xs text-slate-500",
										children: "No transactions yet."
									}) : /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "divide-y divide-slate-100 text-xs",
										children: selectedCustomerTx.items.map((t) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "py-2 flex justify-between gap-4",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: [
												t.description,
												" ",
												/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
													className: "font-mono text-slate-400",
													children: [
														"(",
														t.reference,
														")"
													]
												})
											] }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "font-mono font-semibold tabular-nums",
												children: [t.type === "debit" ? "−" : "+", formatNaira(t.amountKobo)]
											})]
										}, t.reference))
									})]
								})
							]
						}),
						tab === "verifications" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-4",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap gap-3",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "text",
										value: verSearch,
										onChange: (e) => setVerSearch(e.target.value),
										placeholder: "Search reference or customer email…",
										className: "rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm min-w-[220px]"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
										value: verCategory,
										onChange: (e) => setVerCategory(e.target.value),
										className: "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "ALL",
												children: "All Categories"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "NIN",
												children: "NIN"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "BVN",
												children: "BVN"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "CAC",
												children: "CAC"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "MODIFICATION",
												children: "Modifications"
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("select", {
										value: verStatus,
										onChange: (e) => setVerStatus(e.target.value),
										className: "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "all",
												children: "All Statuses"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "pending",
												children: "Pending / Needs Review"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "succeeded",
												children: "Verified / Succeeded"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "failed",
												children: "Failed"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("option", {
												value: "needs_reconciliation",
												children: "Needs Status Check"
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: loadVerifications,
										className: "px-4 py-2 rounded-lg bg-[#083D1F] text-white text-xs font-semibold",
										children: "Apply"
									})
								]
							}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: "rounded-xl bg-white border border-slate-200 overflow-x-auto",
								children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
									className: "w-full text-left border-collapse text-xs",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
										className: "border-b border-slate-200 bg-slate-50 text-slate-500 font-medium",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("th", {
												className: "py-3 px-4",
												children: "Reference"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("th", {
												className: "py-3 px-4",
												children: "Customer"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("th", {
												className: "py-3 px-4",
												children: "Service"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("th", {
												className: "py-3 px-4",
												children: "Masked ID"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("th", {
												className: "py-3 px-4",
												children: "Provider Status"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("th", {
												className: "py-3 px-4",
												children: "Status"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("th", {
												className: "py-3 px-4 text-right",
												children: "Fee"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("th", {
												className: "py-3 px-4 text-right",
												children: "Action"
											})
										]
									}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
										className: "divide-y divide-slate-100",
										children: verifications.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
											colSpan: 8,
											className: "py-8 text-center text-slate-500",
											children: "No matching verification requests."
										}) }) : verifications.map((v) => {
											const isPending = v.status === "pending" || v.status === "processing" || v.status === "needs_reconciliation";
											return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
												className: "hover:bg-slate-50",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4 font-mono whitespace-nowrap",
														children: v.reference
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4",
														children: v.customerEmail
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4 font-medium text-slate-900",
														children: v.serviceName
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4 font-mono tabular-nums",
														children: v.maskedIdentifier
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4 font-mono text-slate-600",
														children: v.providerStatus || "—"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4",
														children: /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: v.status })
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4 text-right font-mono font-semibold tabular-nums",
														children: formatNaira(v.amountChargedKobo)
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-3 px-4 text-right whitespace-nowrap",
														children: isPending ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
															className: "inline-flex items-center gap-1.5",
															children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
																type: "button",
																onClick: () => void handleResolveVerification(v.reference, "approve"),
																className: "rounded-md bg-[#0D5C2F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#083D1F]",
																children: "Approve"
															}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																type: "button",
																onClick: () => void handleResolveVerification(v.reference, "fail"),
																className: "rounded-md border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100",
																children: "Fail"
															})]
														}) : /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "text-[11px] text-slate-400",
															children: "Settled"
														})
													})
												]
											}, v.reference);
										})
									})]
								})
							})]
						}),
						tab === "pricing" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-8",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: "rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950",
								children: "Enable or disable each verification service independently. Turning off one service does not turn off other NIN or BVN services."
							}), [
								{
									title: "NIN Services",
									category: "NIN"
								},
								{
									title: "BVN Services",
									category: "BVN"
								},
								{
									title: "Other Verification Services",
									category: "OTHER"
								}
							].map((group) => {
								const groupServices = services.filter((svc) => group.category === "OTHER" ? !["NIN", "BVN"].includes((svc.category || "").toUpperCase()) : (svc.category || "").toUpperCase() === group.category);
								if (!groupServices.length) return null;
								return /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
									className: "space-y-3",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center justify-between gap-3",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
											className: "font-display text-lg font-bold text-[#083D1F]",
											children: group.title
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "text-xs text-slate-500",
											children: [
												groupServices.filter((svc) => svc.isEnabled).length,
												" of ",
												groupServices.length,
												" enabled"
											]
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "space-y-3",
										children: groupServices.map((svc) => /* @__PURE__ */ import_jsx_runtime.jsx(ServicePriceEditor, {
											service: svc,
											onSave: handleUpdateService,
											onOpenNinModPricing: svc.code === "nin_modification" && hasPermission("verifications:read") ? () => {
												setNinModInitialSubTab("pricing");
												navigateTab("nin-mods");
											} : void 0
										}, svc.id))
									})]
								}, group.category);
							})]
						}),
						tab === "api" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "grid grid-cols-1 lg:grid-cols-12 gap-6",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
								onSubmit: handleSaveApiConfig,
								className: "lg:col-span-8 space-y-6",
								children: [
									apiConfig && apiConfig.configuredEnvironment !== "mock" && !apiConfig.hasApiKey && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-xl bg-amber-50 border border-amber-300 p-4 text-xs text-amber-950 space-y-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "font-bold text-amber-950",
											children: [
												"Hubbu API Key Missing in ",
												apiConfig.configuredEnvironment.toUpperCase(),
												" Mode"
											]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("p", { children: "No active Hubbu API key is currently stored in the database or server environment, so live submissions will not reach Hubbu until you paste and save your key below." })]
									}),
									apiConfig && (apiConfig.paystackKeyNeedsResave || apiConfig.apiKeyNeedsResave || apiConfig.encryptionKeyConfigured === false) && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-900 space-y-1.5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "font-bold text-red-950",
												children: "Action Required: Keep API & Paystack Keys Permanent Across Restarts"
											}),
											apiConfig.encryptionKeyConfigured === false && /* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "font-mono font-semibold",
													children: "ENCRYPTION_KEY"
												}),
												" is missing on your ",
												/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "backend server" }),
												" (set it in ",
												/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "Google AI Studio → Settings → Secrets" }),
												", or your server's environment variables). Without it, encrypted Hubbu and Paystack keys saved here reset on every server restart."
											] }),
											(apiConfig.paystackKeyNeedsResave || apiConfig.apiKeyNeedsResave) && /* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: [
												"After setting a permanent 64-character hex ",
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "font-mono font-semibold",
													children: "ENCRYPTION_KEY"
												}),
												" on the backend and restarting, re-paste",
												" ",
												apiConfig.paystackKeyNeedsResave ? /* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "your Paystack Secret Key" }) : null,
												apiConfig.paystackKeyNeedsResave && apiConfig.apiKeyNeedsResave ? " and " : null,
												apiConfig.apiKeyNeedsResave ? /* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "your Hubbu API Key" }) : null,
												" below and click Save (or set ",
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "font-mono font-semibold",
													children: "PAYSTACK_SECRET_KEY"
												}),
												" / ",
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "font-mono font-semibold",
													children: "API_SECRET_KEY"
												}),
												" in backend Secrets)."
											] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-xl bg-white border border-slate-200 p-6 space-y-4",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "pb-3 border-b border-slate-200",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "font-display text-lg font-bold text-[#083D1F]",
													children: "1. Hubbu Verification API"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1 text-xs text-slate-600",
													children: "Enter your single Hubbu API key and endpoint paths once. Every verification service on the website (NIN, BVN, CAC, and Modifications) automatically routes through this connection. Keys are encrypted with AES-256-GCM and never shown again after saving."
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-medium text-slate-700 mb-1",
													children: "Provider"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													readOnly: true,
													value: "Hubbu",
													className: "w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800"
												})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-medium text-slate-700 mb-1",
													children: "Environment"
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
													value: apiForm.environment,
													onChange: (e) => setApiForm((p) => ({
														...p,
														environment: e.target.value
													})),
													className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "mock",
															children: "Mock Testing Mode"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "sandbox",
															children: "Hubbu Sandbox"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "live",
															children: "Hubbu Live Production"
														})
													]
												})] })]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
												className: "block text-xs font-medium text-slate-700 mb-1",
												children: "Hubbu API Base URL (HTTPS only)"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "url",
												placeholder: "https://hubbu.com.ng/api/v1",
												value: apiForm.baseUrl,
												onChange: (e) => setApiForm((p) => ({
													...p,
													baseUrl: e.target.value
												})),
												className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
											})] }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "block text-xs font-medium text-slate-700 mb-1",
												children: [
													"Hubbu API Key (Stored: ",
													/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-mono",
														children: apiConfig?.apiKeyMasked || "Not configured"
													}),
													")"
												]
											}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "password",
												placeholder: "Paste your Hubbu API key (leave blank to keep saved key)",
												value: apiForm.apiSecretKey,
												onChange: (e) => setApiForm((p) => ({
													...p,
													apiSecretKey: e.target.value
												})),
												className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
											})] }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-medium text-slate-700 mb-1",
													children: "Authentication Header Format"
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
													value: apiForm.authHeaderType,
													onChange: (e) => setApiForm((p) => ({
														...p,
														authHeaderType: e.target.value
													})),
													className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "bearer",
															children: "Authorization: Bearer <key>"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "x-api-key",
															children: "X-API-KEY: <key>"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "api-key",
															children: "api-key: <key>"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("option", {
															value: "custom",
															children: "Custom Header Name"
														})
													]
												})] }), apiForm.authHeaderType === "custom" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-medium text-slate-700 mb-1",
													children: "Custom Header Name"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													placeholder: "e.g. X-Hubbu-Key",
													value: apiForm.authHeaderName,
													onChange: (e) => setApiForm((p) => ({
														...p,
														authHeaderName: e.target.value
													})),
													className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
												})] })]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "pt-3 border-t border-slate-200 space-y-3",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex flex-wrap items-start justify-between gap-3",
														children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
															className: "max-w-xl",
															children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
																className: "font-display text-sm font-semibold text-[#083D1F]",
																children: "Hubbu Service Routing Paths"
															}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
																className: "mt-0.5 text-xs text-slate-600",
																children: [
																	"Confirmed live on ",
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "font-mono",
																		children: "hubbu.com.ng/api/v1"
																	}),
																	": ",
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "font-mono",
																		children: "/balance"
																	}),
																	", ",
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "font-mono",
																		children: "/nin/verify"
																	}),
																	", and ",
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "font-mono",
																		children: "/bvn/verify"
																	}),
																	". Copy exact paths for Personalization, IPE Clearance, NIN Validation, Modifications, BVN Retrieve/Match, and CAC from your logged-in ",
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "font-mono",
																		children: "hubbu.com.ng/developer-api"
																	}),
																	" dashboard."
																]
															})]
														}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
															type: "button",
															disabled: probingRoutes,
															onClick: () => void handleProbeRoutes(),
															className: "px-3.5 py-2 rounded-lg border border-[#0D5C2F] text-xs font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] disabled:opacity-60 whitespace-nowrap",
															children: probingRoutes ? "Checking Paths…" : "Check Mapped Paths"
														})]
													}),
													probeMessage && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
														className: `rounded-lg border px-3 py-2 text-xs ${probeMessage.kind === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : probeMessage.kind === "warning" ? "bg-amber-50 border-amber-200 text-amber-950" : "bg-red-50 border-red-200 text-red-900"}`,
														children: probeMessage.text
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("div", {
														className: "space-y-2.5",
														children: MAPPABLE_OPERATIONS.map((op) => {
															const current = apiForm.endpointMappings[op.key] || {
																path: "",
																method: "POST"
															};
															const isMapped = Boolean(current.path?.trim().startsWith("/"));
															const probe = routeProbeResults[op.key];
															return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																className: "space-y-1",
																children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																	className: "grid grid-cols-1 sm:grid-cols-12 gap-2 items-center",
																	children: [
																		/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																			className: "sm:col-span-4 min-w-0",
																			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
																				className: "text-xs font-medium text-slate-900 truncate flex items-center gap-1.5",
																				children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: `inline-block h-2 w-2 rounded-full shrink-0 ${probe?.state === "not_found" || probe?.state === "error" ? "bg-red-500" : probe?.state === "reachable" || isMapped ? "bg-emerald-600" : "bg-amber-400"}` }), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																					className: "truncate",
																					children: op.label
																				})]
																			}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
																				className: "font-mono text-[11px] text-slate-500 pl-3.5 flex flex-wrap items-center gap-1.5",
																				children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: op.key }), probe ? /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																					className: `font-sans font-semibold text-[10px] ${probe.state === "reachable" ? "text-emerald-700" : probe.state === "not_found" ? "text-red-700" : "text-amber-700"}`,
																					children: ["· ", probe.state === "reachable" ? "Reachable" : probe.state === "not_found" ? "404 Not Found" : "Error"]
																				}) : !isMapped ? /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "· unmapped" }) : null]
																			})]
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																			className: "sm:col-span-2",
																			children: /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
																				"aria-label": `${op.label} HTTP method`,
																				value: current.method || "POST",
																				onChange: (e) => setApiForm((p) => ({
																					...p,
																					endpointMappings: {
																						...p.endpointMappings,
																						[op.key]: {
																							...current,
																							method: e.target.value === "GET" ? "GET" : "POST"
																						}
																					}
																				})),
																				className: "w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs bg-white",
																				children: [/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																					value: "POST",
																					children: "POST"
																				}), /* @__PURE__ */ import_jsx_runtime.jsx("option", {
																					value: "GET",
																					children: "GET"
																				})]
																			})
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("div", {
																			className: "sm:col-span-6",
																			children: /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																				type: "text",
																				"aria-label": `${op.label} endpoint path`,
																				placeholder: op.hint,
																				value: current.path || "",
																				onChange: (e) => setApiForm((p) => ({
																					...p,
																					endpointMappings: {
																						...p.endpointMappings,
																						[op.key]: {
																							...current,
																							method: current.method || "POST",
																							path: e.target.value
																						}
																					}
																				})),
																				className: "w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
																			})
																		})
																	]
																}), probe && /* @__PURE__ */ import_jsx_runtime.jsx("p", {
																	className: `text-[11px] pl-3.5 ${probe.state === "reachable" ? "text-emerald-700" : probe.state === "not_found" ? "text-red-700" : "text-amber-700"}`,
																	children: probe.note
																})]
															}, op.key);
														})
													})
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-medium text-slate-700 mb-1",
													children: "Request Timeout (ms)"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "number",
													min: 3e3,
													max: 3e4,
													value: apiForm.timeoutMs,
													onChange: (e) => setApiForm((p) => ({
														...p,
														timeoutMs: Number(e.target.value)
													})),
													className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
												})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-medium text-slate-700 mb-1",
													children: "Safe Retries"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "number",
													min: 0,
													max: 2,
													value: apiForm.maxRetries,
													onChange: (e) => setApiForm((p) => ({
														...p,
														maxRetries: Number(e.target.value)
													})),
													className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
												})] })]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "flex items-center gap-2 text-xs text-slate-700",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "checkbox",
													checked: apiForm.isEnabled,
													onChange: (e) => setApiForm((p) => ({
														...p,
														isEnabled: e.target.checked
													}))
												}), "Enable Hubbu verification services for customers"]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-xl bg-white border border-slate-200 p-6 space-y-4",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "pb-3 border-b border-slate-200",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "font-display text-lg font-bold text-[#083D1F]",
													children: "2. Paystack Wallet Payments"
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
													className: "mt-1 text-xs text-slate-600",
													children: [
														"Paystack is the sole payment gateway for funding customer NGN wallets. Paste your Paystack Secret Key (",
														/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "font-mono",
															children: "sk_test_..."
														}),
														" or ",
														/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "font-mono",
															children: "sk_live_..."
														}),
														") to enable real checkout and automatic HMAC-SHA512 webhook verification."
													]
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "block text-xs font-medium text-slate-700 mb-1",
												children: [
													"Paystack Secret Key (Stored: ",
													/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-mono",
														children: apiConfig?.paystackKeyMasked || "Not configured"
													}),
													")"
												]
											}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "password",
												placeholder: "sk_live_... or sk_test_... (leave blank to keep saved key)",
												value: apiForm.paystackSecretKey,
												onChange: (e) => setApiForm((p) => ({
													...p,
													paystackSecretKey: e.target.value
												})),
												className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
											})] }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
												className: "block text-xs font-medium text-slate-700 mb-1",
												children: "Paystack Webhook URL (Paste in Paystack Dashboard)"
											}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex gap-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													readOnly: true,
													value: apiConfig?.paystackWebhookUrl || `${window.location.origin}/api/webhooks/payments`,
													className: "flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: () => {
														const url = apiConfig?.paystackWebhookUrl || `${window.location.origin}/api/webhooks/payments`;
														navigator.clipboard?.writeText(url);
														setFeedback({
															kind: "success",
															text: "Paystack webhook URL copied."
														});
													},
													className: "px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap",
													children: "Copy URL"
												})]
											})] })
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex flex-wrap gap-3",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "submit",
											className: "px-5 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-xs font-semibold text-white",
											children: "Save Hubbu & Paystack Settings"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: handleRunHealthCheck,
											className: "px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50",
											children: "Run Health Check"
										})]
									})
								]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "lg:col-span-4 space-y-4",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "rounded-xl bg-white border border-slate-200 p-5 space-y-3 text-xs",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex items-center justify-between gap-2",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
												className: "font-display text-sm font-semibold text-[#083D1F]",
												children: "Hubbu Connection"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												disabled: checkingBalance,
												onClick: loadHubbuBalance,
												className: "px-2.5 py-1 rounded-md border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60",
												children: checkingBalance ? "Checking…" : "Check Balance"
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "font-mono font-semibold text-slate-900",
											children: apiConfig?.lastHealthStatus || "mock_mode"
										}),
										hubbuBalance && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: `rounded-lg p-3 border text-xs ${!hubbuBalance.ok ? "bg-red-50 border-red-200 text-red-900" : hubbuBalance.balance !== null && hubbuBalance.balance < 200 ? "bg-amber-50 border-amber-200 text-amber-950" : "bg-emerald-50 border-emerald-200 text-emerald-950"}`,
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
												className: "font-semibold",
												children: [
													"Live Hubbu Wallet:",
													" ",
													/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-mono",
														children: hubbuBalance.balance !== null ? `${hubbuBalance.currency} ${hubbuBalance.balance.toLocaleString("en-NG", { minimumFractionDigits: 2 })}` : hubbuBalance.ok ? `Connected (HTTP ${hubbuBalance.httpStatus})` : "Unavailable"
													})
												]
											}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "mt-1 leading-snug opacity-90",
												children: hubbuBalance.message
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "text-slate-600 leading-relaxed",
											children: apiConfig?.lastHealthMessage
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "pt-2 border-t border-slate-100 text-slate-500",
											children: ["Mapped Hubbu paths: ", /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "font-mono font-semibold text-slate-900",
												children: [
													Object.values(apiConfig?.endpointMappings || {}).filter((m) => m?.path?.trim()).length,
													" / ",
													MAPPABLE_OPERATIONS.length
												]
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "text-slate-500",
											children: [
												"Total API logs: ",
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "font-mono font-semibold",
													children: apiStats.totalCalls
												}),
												" · Errors: ",
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "font-mono font-semibold text-red-700",
													children: apiStats.errorCalls
												})
											]
										})
									]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "rounded-xl bg-white border border-slate-200 p-5 space-y-2 text-xs",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
											className: "font-display text-sm font-semibold text-[#083D1F]",
											children: "Paystack Status"
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "font-mono font-semibold text-slate-900",
											children: apiConfig?.paystackMode === "live_configured" ? "Configured (Live Checkout)" : apiConfig?.hasPaystackKey ? "Test Mode (sk_test_ Key — Live Key Needed)" : "Sandbox Mode (Key Needed)"
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "text-slate-600 leading-relaxed",
											children: apiConfig?.paystackMode === "live_configured" ? "Customer deposits initialize real Paystack Checkout sessions and verify both via webhook and server-side API check." : apiConfig?.hasPaystackKey ? "A Paystack test key is currently saved. Replace it with a live secret key (sk_live_...) in API Management or your backend secrets (PAYSTACK_SECRET_KEY) to enable real NGN wallet funding." : "Enter your live Paystack Secret Key (sk_live_...) in API Management or set PAYSTACK_SECRET_KEY in your backend secrets to enable real NGN wallet funding."
										})
									]
								})]
							})]
						}),
						tab === "finance" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-6",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center justify-between gap-4",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
										className: "font-display text-base font-semibold text-[#083D1F]",
										children: "Financial Ledger & Refunds"
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: handleExportCsv,
										className: "inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#083D1F] text-white text-xs font-semibold hover:bg-[#0D5C2F]",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), "Export CSV Report"]
									})]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
									onSubmit: handleRefund,
									className: "rounded-xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row gap-3 items-end",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex-1 w-full",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
												className: "block text-xs font-medium text-slate-700 mb-1",
												children: "Verification Reference"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												required: true,
												placeholder: "NT-VER-...",
												value: refundForm.verificationReference,
												onChange: (e) => setRefundForm((p) => ({
													...p,
													verificationReference: e.target.value
												})),
												className: "w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex-1 w-full",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
												className: "block text-xs font-medium text-slate-700 mb-1",
												children: "Refund Reason"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												required: true,
												placeholder: "e.g. Provider outage adjustment",
												value: refundForm.reason,
												onChange: (e) => setRefundForm((p) => ({
													...p,
													reason: e.target.value
												})),
												className: "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "submit",
											className: "px-5 py-2 rounded-lg bg-[#059669] text-white text-xs font-semibold whitespace-nowrap",
											children: "Issue Refund"
										})
									]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "grid grid-cols-1 lg:grid-cols-2 gap-6",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-xl bg-white border border-slate-200 overflow-x-auto",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "px-5 py-3.5 border-b border-slate-200 font-display text-sm font-semibold",
											children: "Wallet Transactions"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("table", {
											className: "w-full text-left text-xs",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
												className: "divide-y divide-slate-100",
												children: financeTx.map((tx) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
													className: "py-2.5 px-4",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "font-medium text-slate-900",
														children: tx.customerEmail
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
														className: "font-mono text-[11px] text-slate-500",
														children: [
															tx.reference,
															" · ",
															tx.category
														]
													})]
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("td", {
													className: `py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${tx.type === "debit" ? "text-slate-900" : "text-emerald-700"}`,
													children: [tx.type === "debit" ? "−" : "+", formatNaira(tx.amountKobo)]
												})] }, tx.reference))
											})
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-xl bg-white border border-slate-200 overflow-x-auto",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "px-5 py-3.5 border-b border-slate-200 font-display text-sm font-semibold",
											children: "Payment Deposits"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("table", {
											className: "w-full text-left text-xs",
											children: /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
												className: "divide-y divide-slate-100",
												children: financePayments.map((p) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
														className: "py-2.5 px-4",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "font-medium text-slate-900",
															children: p.customerEmail
														}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
															className: "font-mono text-[11px] text-slate-500",
															children: [
																p.reference,
																" · ",
																p.gateway
															]
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-2.5 px-4",
														children: /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: p.status })
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("td", {
														className: "py-2.5 px-4 text-right font-mono font-semibold tabular-nums",
														children: formatNaira(p.amountKobo)
													})
												] }, p.reference))
											})
										})]
									})]
								})
							]
						}),
						tab === "logs" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "grid grid-cols-1 lg:grid-cols-2 gap-6",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl bg-white border border-slate-200 overflow-hidden",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "px-5 py-3.5 border-b border-slate-200 font-display text-sm font-semibold",
									children: "Audit Trail"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "divide-y divide-slate-100 max-h-[520px] overflow-y-auto text-xs",
									children: auditLogs.map((l) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "px-4 py-3",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex justify-between gap-2",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-mono font-semibold text-slate-900",
												children: l.action
											}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "text-slate-400",
												children: formatDateTime(l.createdAt)
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "mt-0.5 text-slate-500",
											children: [
												l.actorRole,
												" · ",
												l.resourceType,
												" ",
												l.resourceId
											]
										})]
									}, l.id))
								})]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl bg-white border border-slate-200 overflow-hidden",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "px-5 py-3.5 border-b border-slate-200 font-display text-sm font-semibold",
									children: "Redacted API Request Logs"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "divide-y divide-slate-100 max-h-[520px] overflow-y-auto text-xs",
									children: apiLogs.map((l) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "px-4 py-3",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex justify-between gap-2",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "font-mono font-semibold text-slate-900",
												children: [
													l.httpMethod,
													" ",
													l.endpointPath
												]
											}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "font-mono text-slate-500",
												children: [
													l.httpStatus ?? "ERR",
													" · ",
													l.durationMs,
													"ms"
												]
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "mt-0.5 font-mono text-[11px] text-slate-500 break-all",
											children: l.responseRedacted
										})]
									}, l.id))
								})]
							})]
						})
					]
				})]
			})
		]
	});
};
var DEFAULT_NIN_VALIDATION_PRICES_NAIRA = {
	"No Record Found": 999,
	"SIM Validation": 999,
	"vNIN Validation": 1200,
	"Update Records Validation": 999,
	"Bank Validation": 999,
	"Modification Validation": 999,
	"Photographic Error": 999
};
var ServicePriceEditor = ({ service, onSave, onOpenNinModPricing }) => {
	const [baseCost, setBaseCost] = import_react.useState(String((service.baseCostKobo || 0) / 100));
	const [price, setPrice] = import_react.useState(String(service.priceKobo / 100));
	const [enabled, setEnabled] = import_react.useState(service.isEnabled);
	const [savingToggle, setSavingToggle] = import_react.useState(false);
	const [validationPrices, setValidationPrices] = import_react.useState(() => Object.fromEntries(Object.entries(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).map(([key, fallback]) => [key, String((service.validationPricesJson?.[key] ?? fallback * 100) / 100)])));
	const [savingValidationPrices, setSavingValidationPrices] = import_react.useState(false);
	import_react.useEffect(() => {
		setBaseCost(String((service.baseCostKobo || 0) / 100));
		setPrice(String(service.priceKobo / 100));
		setEnabled(service.isEnabled);
		setValidationPrices(Object.fromEntries(Object.entries(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).map(([key, fallback]) => [key, String((service.validationPricesJson?.[key] ?? fallback * 100) / 100)])));
	}, [
		service.id,
		service.baseCostKobo,
		service.priceKobo,
		service.isEnabled,
		service.validationPricesJson
	]);
	const margin = Number(baseCost) > 0 ? Math.round((Number(price) - Number(baseCost)) / Number(baseCost) * 100) : 0;
	const toggleService = async () => {
		if (savingToggle) return;
		setSavingToggle(true);
		const nextEnabled = !enabled;
		if (await onSave(service, { isEnabled: nextEnabled })) setEnabled(nextEnabled);
		setSavingToggle(false);
	};
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: `rounded-xl bg-white border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${enabled ? "border-slate-200" : "border-red-200 bg-red-50/40"}`,
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "max-w-md",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "text-xs text-slate-500",
						children: [
							service.category,
							" · ",
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "font-mono",
								children: service.code
							})
						]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: `rounded-full px-2.5 py-1 text-[10px] font-bold ${enabled ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`,
						children: enabled ? "ENABLED" : "DISABLED"
					})]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
					className: "font-display text-base font-semibold text-[#083D1F]",
					children: service.name
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "mt-1 text-xs text-slate-600",
					children: service.description
				}),
				service.code === "nin_validation" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "mt-4 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-xs font-bold text-[#083D1F]",
							children: "NIN Validation option prices (₦)"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-1 text-[11px] leading-5 text-slate-600",
							children: "These seven option prices are the amounts shown to customers and charged from their wallets. Set them here; the general service price field does not apply to these options."
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2",
							children: Object.keys(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).map((option) => /* @__PURE__ */ import_jsx_runtime.jsxs("label", {
								className: "text-[11px] text-slate-600",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "mb-1 block",
									children: option
								}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "number",
									min: 0,
									step: 1,
									value: validationPrices[option] ?? "",
									onChange: (e) => setValidationPrices((current) => ({
										...current,
										[option]: e.target.value
									})),
									className: "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
								})]
							}, option))
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							disabled: savingValidationPrices,
							onClick: async () => {
								if (Object.keys(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).some((key) => validationPrices[key] === void 0 || validationPrices[key].trim() === "" || !Number.isFinite(Number(validationPrices[key])) || Number(validationPrices[key]) < 0 || Number(validationPrices[key]) > 5e5)) return;
								setSavingValidationPrices(true);
								await onSave(service, { validationPricesNaira: Object.fromEntries(Object.keys(DEFAULT_NIN_VALIDATION_PRICES_NAIRA).map((key) => [key, Number(validationPrices[key])])) });
								setSavingValidationPrices(false);
							},
							className: "mt-3 rounded-lg bg-[#083D1F] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60",
							children: savingValidationPrices ? "Saving option prices…" : "Save NIN Validation Prices"
						})
					]
				}),
				service.code === "nin_modification" && onOpenNinModPricing && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "mt-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 flex flex-wrap items-center justify-between gap-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-[11px] leading-5 text-slate-700",
						children: "Edit prices for all 24 NIN modification types (Name, DOB, Phone, Address, Gender, 6–35 yrs DOB Gaps, Attestation Form, Delink Issue, Self-Service Unlinking & Affidavit fee)."
					}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: onOpenNinModPricing,
						className: "rounded-lg bg-[#083D1F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D5C2F] shrink-0",
						children: "Edit All Modification Prices"
					})]
				})
			]
		}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-end gap-3",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
					className: "block text-[11px] text-slate-500 mb-1",
					children: "Provider Cost (₦)"
				}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
					type: "number",
					min: 0,
					step: 10,
					value: baseCost,
					onChange: (e) => setBaseCost(e.target.value),
					className: "w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
				})] }),
				service.code !== "nin_validation" && service.code !== "nin_modification" && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
					className: "block text-[11px] text-slate-500 mb-1",
					children: "Customer Price (₦)"
				}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
					type: "number",
					min: 0,
					step: 10,
					value: price,
					onChange: (e) => setPrice(e.target.value),
					className: "w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
				})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "pb-1.5 text-xs font-mono text-slate-600 w-20",
					children: [margin, "% margin"]
				})] }),
				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: toggleService,
					disabled: savingToggle,
					"aria-label": `${enabled ? "Disable" : "Enable"} ${service.name} only`,
					className: `min-w-32 rounded-lg px-4 py-2 text-xs font-bold text-white disabled:opacity-60 ${enabled ? "bg-red-700 hover:bg-red-800" : "bg-emerald-700 hover:bg-emerald-800"}`,
					children: savingToggle ? "Updating…" : enabled ? "Disable this service" : "Enable this service"
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: () => onSave(service, {
						baseCostNaira: Number(baseCost),
						...service.code === "nin_validation" || service.code === "nin_modification" ? {} : { priceNaira: Number(price) }
					}),
					className: "px-4 py-2 rounded-lg bg-[#083D1F] text-white text-xs font-semibold hover:bg-[#0D5C2F]",
					children: service.code === "nin_validation" || service.code === "nin_modification" ? "Save provider cost" : "Save pricing"
				})
			]
		})]
	});
};
export { AdminConsole };
