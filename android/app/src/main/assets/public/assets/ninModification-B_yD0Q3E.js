import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { s as formatDateTime } from "./index-CWEZwnad.js";
import { t as require_jsx_runtime } from "./react-vendor-BiK9FxCO.js";
import { l as require_react } from "./charts-vendor-m2t8yCsf.js";
import { R as Info, at as CircleX, d as TriangleAlert, ft as Bell, nt as Clock, ot as CircleCheck, st as CircleAlert, ut as CheckCheck } from "./icons-vendor-EgiusJyg.js";
// src/components/StatusText.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var StatusText = ({ status, className = "" }) => {
	const s = (status || "").toLowerCase();
	if (s === "succeeded" || s === "successful" || s === "completed" || s === "verified" || s === "active") return /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap ${className}`,
		children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-3.5 h-3.5 shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: s === "succeeded" ? "Verified" : s.charAt(0).toUpperCase() + s.slice(1) })]
	});
	if (s === "needs_reconciliation" || s === "warning") return /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap ${className}`,
		children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-3.5 h-3.5 shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Needs Status Check" })]
	});
	if (s === "pending" || s === "processing" || s === "initialized") return /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap ${className}`,
		children: [/* @__PURE__ */ import_jsx_runtime.jsx(Clock, { className: "w-3.5 h-3.5 shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: s.charAt(0).toUpperCase() + s.slice(1) })]
	});
	if (s === "failed" || s === "rejected" || s === "suspended" || s === "reversed") return /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
		className: `inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap ${className}`,
		children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleX, { className: "w-3.5 h-3.5 shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: s.charAt(0).toUpperCase() + s.slice(1) })]
	});
	return /* @__PURE__ */ import_jsx_runtime.jsx("span", {
		className: `text-xs font-medium text-slate-600 ${className}`,
		children: status || "—"
	});
};
// src/components/NotificationBellMenu.tsx
var DEPOSIT_NOTIFICATION_PATTERN = /\b(wallet funded|deposit|wallet credited)\b/i;
var ADMIN_MESSAGE_PATTERN = /\b(message from admin|admin message|admin announcement|admin notice|admin update|by admin|wallet adjusted by admin|low provider balance)\b/i;
var WORK_ORDER_PATTERN = /\bnew work order\b/i;
function isWorkOrderNotification(title, message) {
	return WORK_ORDER_PATTERN.test(`${title} ${message}`);
}
function isAllowedBellNotification(title, message) {
	const combined = `${title} ${message}`;
	return DEPOSIT_NOTIFICATION_PATTERN.test(combined) || ADMIN_MESSAGE_PATTERN.test(combined) || WORK_ORDER_PATTERN.test(combined);
}
function normalizeKind(raw) {
	const lower = raw.toLowerCase();
	if (lower === "success") return "success";
	if (lower === "error" || lower === "failed") return "error";
	if (lower === "warning" || lower === "warn") return "warning";
	return "info";
}
var NotificationBellMenu = ({ serverNotifications, onReviewWorkOrder, onNotificationClick, onMarkServerRead, onRefreshServer, footerLabel, onFooterClick }) => {
	const [open, setOpen] = import_react.useState(false);
	const [marking, setMarking] = import_react.useState(false);
	const rootRef = import_react.useRef(null);
	import_react.useEffect(() => {
		if (!open) return;
		const onPointerDown = (e) => {
			if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
		};
		const onKeyDown = (e) => {
			if (e.key === "Escape") setOpen(false);
		};
		document.addEventListener("mousedown", onPointerDown);
		document.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("mousedown", onPointerDown);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, [open]);
	const filtered = import_react.useMemo(() => {
		return serverNotifications.filter((n) => isAllowedBellNotification(n.title, n.message)).filter((n) => !isWorkOrderNotification(n.title, n.message) || !n.isRead).sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)).slice(0, 200);
	}, [serverNotifications]);
	const unreadCount = import_react.useMemo(() => filtered.filter((item) => !item.isRead).length, [filtered]);
	const handleMarkAllRead = async () => {
		if (!onMarkServerRead) return;
		setMarking(true);
		try {
			await onMarkServerRead();
		} finally {
			setMarking(false);
		}
	};
	const handleToggle = () => {
		const next = !open;
		setOpen(next);
		if (next && onRefreshServer) onRefreshServer();
	};
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		ref: rootRef,
		className: "relative",
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
			type: "button",
			"data-no-spinner": "true",
			onClick: handleToggle,
			"aria-label": "Open notifications",
			"aria-expanded": open,
			className: "relative inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#083D1F] min-h-[40px]",
			children: [/* @__PURE__ */ import_jsx_runtime.jsx(Bell, { className: "h-4 w-4" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
				className: `inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${unreadCount > 0 ? "bg-[#0D5C2F] text-white" : "bg-slate-100 text-slate-500"}`,
				children: unreadCount
			})]
		}), open && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			role: "dialog",
			"aria-label": "Notifications",
			className: "fixed right-3 top-16 z-50 w-[min(23rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/15 sm:absolute sm:right-0 sm:top-full sm:mt-2",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
						className: "font-display text-sm font-bold text-[#083D1F]",
						children: "Notifications"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-[11px] text-slate-500",
						children: "Requests, deposits & admin messages"
					})] }), onMarkServerRead && unreadCount > 0 ? /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						"data-no-spinner": "true",
						disabled: marking,
						onClick: () => void handleMarkAllRead(),
						className: "inline-flex items-center gap-1 rounded-lg bg-[#EEF6F1] px-2.5 py-1.5 text-[11px] font-semibold text-[#0D5C2F] hover:bg-[#dceee3] disabled:opacity-60",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(CheckCheck, { className: "h-3.5 w-3.5" }), "Mark read"]
					}) : unreadCount > 0 ? /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
						className: "rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-[#0D5C2F]",
						children: [unreadCount, " unread"]
					}) : null]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "max-h-[24rem] divide-y divide-slate-100 overflow-y-auto",
					children: filtered.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "px-5 py-8 text-center",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx(Bell, { className: "mx-auto h-7 w-7 text-slate-300" }),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-2 text-sm font-medium text-slate-600",
								children: "No notifications yet"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-0.5 text-xs text-slate-400",
								children: "New work orders stay here until you complete a review. Deposits and admin messages remain available."
							})
						]
					}) : filtered.map((item) => {
						const kind = normalizeKind(item.type);
						const isDeposit = DEPOSIT_NOTIFICATION_PATTERN.test(`${item.title} ${item.message}`);
						const icon = kind === "success" ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "h-4 w-4 text-emerald-600" }) : kind === "warning" ? /* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "h-4 w-4 text-amber-600" }) : kind === "error" ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleAlert, { className: "h-4 w-4 text-red-600" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Info, { className: "h-4 w-4 text-sky-600" });
						return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							role: onNotificationClick || isWorkOrderNotification(item.title, item.message) && onReviewWorkOrder ? "button" : void 0,
							tabIndex: onNotificationClick || isWorkOrderNotification(item.title, item.message) && onReviewWorkOrder ? 0 : void 0,
							onClick: () => {
								if (isWorkOrderNotification(item.title, item.message) && onReviewWorkOrder) {
									onNotificationClick?.(item);
									onReviewWorkOrder(item);
								} else if (onNotificationClick) onNotificationClick(item);
								setOpen(false);
							},
							onKeyDown: (event) => {
								if (event.key !== "Enter" && event.key !== " ") return;
								if (event.target !== event.currentTarget) return;
								event.preventDefault();
								if (isWorkOrderNotification(item.title, item.message) && onReviewWorkOrder) {
									onNotificationClick?.(item);
									onReviewWorkOrder(item);
								} else if (onNotificationClick) onNotificationClick(item);
								setOpen(false);
							},
							className: `flex items-start gap-3 px-4 py-3 text-left transition-colors ${item.isRead ? "bg-white" : "bg-[#EEF6F1]/55"} ${onNotificationClick || isWorkOrderNotification(item.title, item.message) && onReviewWorkOrder ? "cursor-pointer hover:bg-[#EEF6F1]" : ""}`,
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "mt-0.5 shrink-0",
								children: icon
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "min-w-0 flex-1",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-start justify-between gap-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "text-xs font-bold text-[#083D1F] leading-snug",
											children: item.title
										}), !item.isRead && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D1FAE5] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-[#065F46]",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { className: "h-1.5 w-1.5 rounded-full bg-[#0D5C2F]" }), "NEW"]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "mt-0.5 text-xs text-slate-600 leading-snug break-words",
										children: item.message
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "mt-1 text-[10px] font-medium text-slate-400",
										children: [
											formatDateTime(item.createdAt),
											" · ",
											isWorkOrderNotification(item.title, item.message) ? "Request" : isDeposit ? "Deposit" : "Admin"
										]
									}),
									isWorkOrderNotification(item.title, item.message) && onReviewWorkOrder && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										"data-no-spinner": "true",
										onClick: (event) => {
											event.stopPropagation();
											onNotificationClick?.(item);
											onReviewWorkOrder(item);
										},
										className: "mt-2 rounded-lg bg-[#0D5C2F] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#083D1F]",
										children: "Review request"
									})
								]
							})]
						}, item.id);
					})
				}),
				footerLabel && onFooterClick && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					"data-no-spinner": "true",
					onClick: () => {
						setOpen(false);
						onFooterClick();
					},
					className: "w-full border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-center text-xs font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1]",
					children: footerLabel
				})
			]
		})]
	});
};
// src/lib/ninModification.ts
var DEFAULT_AFFIDAVIT_ASSISTANCE_FEE_KOBO = 2e5;
var NIN_MOD_STANDARD_OPTIONS = [
	{
		key: "dob",
		mode: "standard",
		label: "Change of Date of Birth",
		defaultPriceKobo: 333e4,
		hasDob: true,
		requiresAttestationFile: true
	},
	{
		key: "name",
		mode: "standard",
		label: "Change of Name",
		defaultPriceKobo: 55e4,
		hasName: true
	},
	{
		key: "phone",
		mode: "standard",
		label: "Change of Phone Number",
		defaultPriceKobo: 55e4,
		hasPhone: true
	},
	{
		key: "address",
		mode: "standard",
		label: "Change of Address",
		defaultPriceKobo: 55e4,
		hasAddress: true
	},
	{
		key: "name_dob",
		mode: "standard",
		label: "Change Name and DOB",
		defaultPriceKobo: 387e4,
		hasDob: true,
		hasName: true,
		requiresAttestationFile: true
	},
	{
		key: "dob_phone",
		mode: "standard",
		label: "Change DOB and Phone Number",
		defaultPriceKobo: 387e4,
		hasDob: true,
		hasPhone: true,
		requiresAttestationFile: true
	},
	{
		key: "dob_address",
		mode: "standard",
		label: "Change DOB and Address",
		defaultPriceKobo: 387e4,
		hasDob: true,
		hasAddress: true,
		requiresAttestationFile: true
	},
	{
		key: "name_phone",
		mode: "standard",
		label: "Change Name and Phone Number",
		defaultPriceKobo: 84e4,
		hasName: true,
		hasPhone: true
	},
	{
		key: "name_address",
		mode: "standard",
		label: "Change Name and Address",
		defaultPriceKobo: 84e4,
		hasName: true,
		hasAddress: true
	},
	{
		key: "address_phone",
		mode: "standard",
		label: "Change Address and Phone Number",
		defaultPriceKobo: 84e4,
		hasPhone: true,
		hasAddress: true
	},
	{
		key: "gender",
		mode: "standard",
		label: "Change of Gender",
		defaultPriceKobo: 15e5,
		hasGender: true
	}
];
var NIN_MOD_DOB_GAP_OPTIONS = [
	{
		key: "dob_gap_6_9",
		mode: "dob_gap",
		label: "DOB 6 - 9 years gap",
		defaultPriceKobo: 75e5
	},
	{
		key: "dob_gap_10_15",
		mode: "dob_gap",
		label: "DOB 10 - 15 years gap",
		defaultPriceKobo: 85e5
	},
	{
		key: "dob_gap_16_20",
		mode: "dob_gap",
		label: "DOB 16 - 20 years gap",
		defaultPriceKobo: 105e5
	},
	{
		key: "dob_gap_21_25",
		mode: "dob_gap",
		label: "DOB 21 - 25 years gap",
		defaultPriceKobo: 115e5
	},
	{
		key: "dob_gap_26_30",
		mode: "dob_gap",
		label: "DOB 26 - 30 years gap",
		defaultPriceKobo: 125e5
	},
	{
		key: "dob_gap_31_35",
		mode: "dob_gap",
		label: "DOB 31 - 35 years gap",
		defaultPriceKobo: 155e5
	}
];
var NIN_MOD_ATTESTATION_OPTION = {
	key: "attestation_form",
	mode: "attestation",
	label: "Attestation Form",
	defaultPriceKobo: 18e5
};
var NIN_MOD_DELINK_OPTIONS = [
	{
		key: "delink_dob",
		mode: "delink_mod",
		label: "Change of Date of Birth (Delink Issue)",
		defaultPriceKobo: 53e5,
		hasDob: true,
		requiresAttestationFile: true
	},
	{
		key: "delink_name",
		mode: "delink_mod",
		label: "Change of Name (Delink Issue)",
		defaultPriceKobo: 18e5,
		hasName: true
	},
	{
		key: "delink_phone",
		mode: "delink_mod",
		label: "Change of Phone Number (Delink Issue)",
		defaultPriceKobo: 18e5,
		hasPhone: true
	},
	{
		key: "delink_address",
		mode: "delink_mod",
		label: "Change of Address (Delink Issue)",
		defaultPriceKobo: 18e5,
		hasAddress: true
	}
];
var NIN_MOD_UNLINK_OPTIONS = [{
	key: "delink_email",
	mode: "self_unlinking",
	label: "Delink email",
	defaultPriceKobo: 7e5
}, {
	key: "recover_email",
	mode: "self_unlinking",
	label: "Recover email",
	defaultPriceKobo: 45e4
}];
var ALL_NIN_MOD_OPTIONS = [
	...NIN_MOD_STANDARD_OPTIONS,
	...NIN_MOD_DOB_GAP_OPTIONS,
	NIN_MOD_ATTESTATION_OPTION,
	...NIN_MOD_DELINK_OPTIONS,
	...NIN_MOD_UNLINK_OPTIONS
];
function findNinModOption(key) {
	return ALL_NIN_MOD_OPTIONS.find((opt) => opt.key === key);
}
var ALLOWED_DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.heic,.heif,application/pdf,image/*";
var MAX_NIN_MOD_FILE_BYTES = 5242880;
function formatNinModPrice(kobo) {
	const naira = Math.round(kobo) / 100;
	return `₦${naira.toLocaleString("en-NG", {
		minimumFractionDigits: Number.isInteger(naira) ? 0 : 2,
		maximumFractionDigits: 2
	})}`;
}
var MONTH_NAMES = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December"
];
function formatDobWithMonthInWords(dateIso) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateIso || "").trim());
	if (!match) return "";
	const year = match[1];
	const monthIdx = Number(match[2]) - 1;
	const day = Number(match[3]);
	if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return "";
	return `${day} ${MONTH_NAMES[monthIdx]} ${year}`;
}
export { NIN_MOD_ATTESTATION_OPTION as a, NIN_MOD_STANDARD_OPTIONS as c, formatDobWithMonthInWords as d, formatNinModPrice as f, StatusText as h, MAX_NIN_MOD_FILE_BYTES as i, NIN_MOD_UNLINK_OPTIONS as l, isAllowedBellNotification as m, ALL_NIN_MOD_OPTIONS as n, NIN_MOD_DELINK_OPTIONS as o, NotificationBellMenu as p, DEFAULT_AFFIDAVIT_ASSISTANCE_FEE_KOBO as r, NIN_MOD_DOB_GAP_OPTIONS as s, ALLOWED_DOC_ACCEPT as t, findNinModOption as u };
