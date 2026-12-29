const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/pdf-vendor-BW9cHmUu.js","assets/rolldown-runtime-nwr4M8im.js"])))=>i.map(i=>d[i]);
import { r as __toESM } from "./rolldown-runtime-nwr4M8im.js";
import { l as require_react } from "./charts-vendor-m2t8yCsf.js";
import { $ as CreditCard, A as MessageCircle, B as IdCard, E as Plus, F as LoaderCircle, I as LayoutDashboard, J as Eye, L as KeyRound, N as LogOut, P as Lock, T as Printer, U as Fingerprint, V as History, W as FileText, X as ExternalLink, Y as EyeOff, Z as Download, at as CircleX, d as TriangleAlert, et as Copy, f as Trash2, g as Smartphone, ht as ArrowLeft, i as Wallet, it as ClipboardList, j as Menu, lt as Check, mt as ArrowRight, n as X, nt as Clock, o as User, ot as CircleCheck, q as FileBadge2, rt as Clock3, st as CircleAlert, tt as CodeXml, u as Upload, v as ShieldCheck, w as RefreshCw, x as SearchCheck } from "./icons-vendor-EgiusJyg.js";
import { a as downloadAuthenticatedFile, c as formatNaira, d as resolveApiUrl, g as __vitePreload, i as apiRequest, l as generateIdempotencyKey, m as PWAInstallButton, p as showToast, s as formatDateTime, t as BrandMark, u as getAuthToken } from "./index-CWEZwnad.js";
import { t as require_jsx_runtime } from "./react-vendor-BiK9FxCO.js";
import { a as NIN_MOD_ATTESTATION_OPTION, c as NIN_MOD_STANDARD_OPTIONS, d as formatDobWithMonthInWords, f as formatNinModPrice, h as StatusText, l as NIN_MOD_UNLINK_OPTIONS, m as isAllowedBellNotification, o as NIN_MOD_DELINK_OPTIONS, p as NotificationBellMenu, s as NIN_MOD_DOB_GAP_OPTIONS, t as ALLOWED_DOC_ACCEPT, u as findNinModOption } from "./ninModification-B_yD0Q3E.js";
// src/components/ConsentNoticeModal.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
var ConsentNoticeModal = ({ onClose }) => /* @__PURE__ */ import_jsx_runtime.jsx("div", {
	className: "fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto",
	children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto",
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "bg-[#0D5C2F] px-6 py-4 text-white flex items-center justify-between gap-4",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex items-center gap-2.5",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, { className: "w-5 h-5 text-emerald-200 shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsx("h3", {
					className: "font-display text-base font-bold",
					children: "Data Owner Authorization Notice"
				})]
			}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
				type: "button",
				onClick: onClose,
				"aria-label": "Close notice",
				className: "p-1.5 rounded-lg text-emerald-100 hover:text-white hover:bg-white/10",
				children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-4 h-4" })
			})]
		}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "p-6 space-y-4 text-sm text-slate-700 leading-relaxed",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsx("p", { children: "By submitting a verification, validation, clearance, or modification request on SmartVarfy, you confirm that you have obtained clear authorization from the owner of the identity details being submitted." }),
				/* @__PURE__ */ import_jsx_runtime.jsx("p", { children: "You agree to use any returned identity information strictly for the authorized purpose requested by the data owner and to handle downloaded slips responsibly." }),
				/* @__PURE__ */ import_jsx_runtime.jsx("p", { children: "For privacy protection, raw 11-digit NIN and BVN numbers are immediately masked in your account history and excluded from application logs. Encrypted slip summaries remain available until their retention window expires." }),
				/* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "pt-2 flex justify-end",
					children: /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: onClose,
						className: "px-5 py-2.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] text-xs font-semibold text-white",
						children: "I Understand"
					})
				})
			]
		})]
	})
});
// src/components/DeveloperApiPanel.tsx
var DeveloperApiPanel = () => {
	const [keys, setKeys] = import_react.useState([]);
	const [label, setLabel] = import_react.useState("");
	const [creating, setCreating] = import_react.useState(false);
	const [newSecret, setNewSecret] = import_react.useState(null);
	const [error, setError] = import_react.useState(null);
	const [copied, setCopied] = import_react.useState(null);
	const [lang, setLang] = import_react.useState("curl");
	const origin = typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";
	const loadKeys = import_react.useCallback(async () => {
		try {
			const data = await apiRequest("/api/customer/api-keys");
			setKeys(data.apiKeys);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Unable to load API keys.");
		}
	}, []);
	import_react.useEffect(() => {
		loadKeys();
	}, [loadKeys]);
	const handleCreate = async (e) => {
		e.preventDefault();
		setError(null);
		setCreating(true);
		try {
			const res = await apiRequest("/api/customer/api-keys", {
				method: "POST",
				body: JSON.stringify({ name: label })
			});
			setNewSecret(res.secretKey);
			setLabel("");
			await loadKeys();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Unable to create API key.");
		} finally {
			setCreating(false);
		}
	};
	const handleRevoke = async (id) => {
		try {
			await apiRequest(`/api/customer/api-keys/${id}`, { method: "DELETE" });
			await loadKeys();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Unable to revoke API key.");
		}
	};
	const copyText = (text, id) => {
		navigator.clipboard?.writeText(text).catch(() => {});
		setCopied(id);
		setTimeout(() => setCopied(null), 1800);
	};
	const snippets = {
		curl: `curl -X POST "${origin}/api/v1/verify" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "serviceCode": "nin_verify",
    "fields": { "nin": "12345678901" },
    "consentAccepted": true,
    "consentPurpose": "Customer KYC Onboarding",
    "idempotencyKey": "req-unique-0001"
  }'`,
		node: `const response = await fetch("${origin}/api/v1/verify", {
  method: "POST",
  headers: {
    "Authorization": "Bearer YOUR_API_KEY",
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    serviceCode: "bvn_verify",
    fields: { bvn: "22123456789" },
    consentAccepted: true,
    consentPurpose: "Customer KYC Onboarding",
    idempotencyKey: crypto.randomUUID()
  })
});
const result = await response.json();`,
		php: `$ch = curl_init("${origin}/api/v1/verify");
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, [
  "Authorization: Bearer YOUR_API_KEY",
  "Content-Type: application/json"
]);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
  "serviceCode" => "cac_verify",
  "fields" => ["rcNumber" => "RC1234567"],
  "consentAccepted" => true,
  "consentPurpose" => "Vendor Due Diligence",
  "idempotencyKey" => uniqid("req_", true)
]));
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
$result = json_decode(curl_exec($ch), true);`
	};
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-6",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-2xl bg-[#0D5C2F] text-white p-6",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-xs font-medium text-emerald-200",
						children: "Developer REST API · /api/v1"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
						className: "mt-1 font-display text-2xl font-bold",
						children: "Integrate NIN, BVN, CAC & Modifications"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "mt-2 text-sm text-emerald-50/90 max-w-2xl",
						children: "Connect your apps, mobile builds, or partner platforms directly to your SmartVarfy wallet. Every request routes through our centralized backend adapter with your upstream provider key kept strictly hidden on the server."
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "mt-3 font-mono text-xs text-emerald-200",
						children: ["Base URL: ", /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
							className: "text-white",
							children: [origin, "/api/v1"]
						})]
					})
				]
			}),
			error && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800",
				children: error
			}),
			newSecret && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-xl bg-amber-50 border border-amber-300 p-5 space-y-2",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-xs font-semibold text-amber-900",
						children: "Copy your new API key now — it will not be shown again."
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("code", {
							className: "flex-1 rounded-lg bg-white border border-amber-200 px-3 py-2 font-mono text-xs break-all text-slate-900",
							children: newSecret
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: () => copyText(newSecret, "new-key"),
							className: "px-3 py-2 rounded-lg bg-[#0B172A] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap",
							children: [copied === "new-key" ? /* @__PURE__ */ import_jsx_runtime.jsx(Check, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Copy, { className: "w-3.5 h-3.5" }), copied === "new-key" ? "Copied" : "Copy"]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => setNewSecret(null),
						className: "text-xs text-amber-800 hover:underline",
						children: "I have saved this key securely"
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-xl bg-white border border-slate-200 p-6 space-y-4",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(KeyRound, { className: "w-4 h-4 text-emerald-700" }), /* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "font-display text-base font-semibold text-[#0B172A]",
							children: "Your API Keys"
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
						onSubmit: handleCreate,
						className: "flex flex-col sm:flex-row gap-3",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
							type: "text",
							required: true,
							placeholder: "Key label (e.g. Production Backend)",
							value: label,
							onChange: (e) => setLabel(e.target.value),
							className: "flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-[#059669] focus:outline-none"
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "submit",
							disabled: creating,
							className: "inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] text-xs font-semibold text-white whitespace-nowrap",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(Plus, { className: "w-3.5 h-3.5" }), creating ? "Generating…" : "Generate API Key"]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "overflow-x-auto border border-slate-200 rounded-lg",
						children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
							className: "w-full text-left border-collapse text-xs",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
								className: "bg-slate-50 border-b border-slate-200 text-slate-500",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-2.5 px-4",
										children: "Label"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-2.5 px-4",
										children: "Prefix"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-2.5 px-4",
										children: "Status"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-2.5 px-4",
										children: "Last Used"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "py-2.5 px-4 text-right",
										children: "Action"
									})
								]
							}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
								className: "divide-y divide-slate-100",
								children: keys.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
									colSpan: 5,
									className: "py-6 text-center text-slate-500",
									children: "No API keys created yet."
								}) }) : keys.map((k) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-3 px-4 font-medium text-slate-900",
										children: k.name
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
										className: "py-3 px-4 font-mono text-slate-600",
										children: [k.keyPrefix, "••••"]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-3 px-4",
										children: k.isActive ? /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-emerald-700 font-medium",
											children: "Active"
										}) : /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-slate-400",
											children: "Revoked"
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-3 px-4 text-slate-500",
										children: formatDateTime(k.lastUsedAt)
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-3 px-4 text-right",
										children: k.isActive && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => handleRevoke(k.id),
											className: "inline-flex items-center gap-1 text-red-700 hover:underline font-medium",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Trash2, { className: "w-3 h-3" }), " Revoke"]
										})
									})
								] }, k.id))
							})]
						})
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-xl bg-white border border-slate-200 overflow-hidden",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "px-6 py-4 border-b border-slate-200",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
						className: "font-display text-base font-semibold text-[#0B172A]",
						children: "REST Endpoints"
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "mt-0.5 text-xs text-slate-500",
						children: [
							"Authenticate using ",
							/* @__PURE__ */ import_jsx_runtime.jsx("code", {
								className: "font-mono",
								children: "Authorization: Bearer YOUR_API_KEY"
							}),
							" or ",
							/* @__PURE__ */ import_jsx_runtime.jsx("code", {
								className: "font-mono",
								children: "X-API-KEY"
							}),
							"."
						]
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "divide-y divide-slate-100 text-xs",
					children: [
						{
							method: "GET",
							path: "/api/v1/services",
							desc: "List enabled verification services, required input fields, and current NGN prices."
						},
						{
							method: "GET",
							path: "/api/v1/wallet/balance",
							desc: "Check your live NGN wallet balance before initiating paid requests."
						},
						{
							method: "POST",
							path: "/api/v1/verify",
							desc: "Execute an authorized NIN, BVN, CAC, Validation, Personalisation, or IPE request with idempotency protection."
						},
						{
							method: "GET",
							path: "/api/v1/verifications/:reference",
							desc: "Retrieve the masked status, slip download URL, and authorized result summary."
						},
						{
							method: "GET",
							path: "/api/v1/verifications/:reference/slip",
							desc: "Download the real printable PDF slip (Regular, Standard, Premium, VNIN, or receipt)."
						}
					].map((ep) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "font-mono",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: `font-semibold mr-2 ${ep.method === "POST" ? "text-[#0D5C2F]" : "text-[#083D1F]"}`,
								children: ep.method
							}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "text-slate-900",
								children: ep.path
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-slate-600",
							children: ep.desc
						})]
					}, ep.path))
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-xl bg-[#083D1F] text-white overflow-hidden",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "px-5 py-3 border-b border-white/10 flex items-center justify-between gap-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "flex items-center gap-1 p-1 bg-white/10 rounded-lg",
						children: [
							"curl",
							"node",
							"php"
						].map((l) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => setLang(l),
							className: `px-3 py-1 rounded text-xs font-medium ${lang === l ? "bg-white text-[#083D1F]" : "text-emerald-100 hover:text-white"}`,
							children: l === "curl" ? "cURL" : l === "node" ? "Node.js" : "PHP"
						}, l))
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: () => copyText(snippets[lang], "snippet"),
						className: "inline-flex items-center gap-1.5 text-xs text-emerald-100 hover:text-white",
						children: [copied === "snippet" ? /* @__PURE__ */ import_jsx_runtime.jsx(Check, { className: "w-3.5 h-3.5 text-emerald-300" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Copy, { className: "w-3.5 h-3.5" }), copied === "snippet" ? "Copied" : "Copy snippet"]
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsx("pre", {
					className: "p-5 overflow-x-auto font-mono text-xs leading-relaxed text-emerald-100",
					children: snippets[lang]
				})]
			})
		]
	});
};
// src/components/CustomerVtuPanel.tsx
var NETWORK_LOGOS = {
	MTN: "/assets/vtu/mtn.png",
	AIRTEL: "/assets/vtu/airtel.png",
	GLO: "/assets/vtu/glo.png",
	"9MOBILE": "/assets/vtu/9mobile.png"
};
var CABLE_LOGOS = {
	DSTV: "/assets/vtu/dstv.png",
	GOTV: "/assets/vtu/gotv.png",
	STARTIME: "/assets/vtu/startimes.png"
};
var CustomerVtuPanel = ({ walletBalanceKobo, initialTab = "data", onGoToWallet, onGoToAccount, onBalanceChanged }) => {
	const [subTab, setSubTab] = import_react.useState(initialTab);
	import_react.useEffect(() => {
		setSubTab(initialTab);
	}, [initialTab]);
	const [catalog, setCatalog] = import_react.useState(null);
	const [orders, setOrders] = import_react.useState([]);
	const [loading, setLoading] = import_react.useState(false);
	const [ordersLoading, setOrdersLoading] = import_react.useState(false);
	const [submitting, setSubmitting] = import_react.useState(false);
	const submitLockRef = import_react.useRef(false);
	const [catalogError, setCatalogError] = import_react.useState("");
	const [feedback, setFeedbackState] = import_react.useState(null);
	const setFeedback = import_react.useCallback((next) => {
		setFeedbackState(next);
		if (next) showToast({
			kind: next.kind,
			text: next.text,
			skipInline: true,
			bellCategory: "purchase",
			saveToBell: false,
			title: next.kind === "success" ? "Purchase Successful" : next.kind === "warning" ? "Order Processing" : "Purchase Update"
		});
	}, []);
	const [transactionPin, setTransactionPin] = import_react.useState("");
	const [dataNetwork, setDataNetwork] = import_react.useState("MTN");
	const [dataTypeFilter, setDataTypeFilter] = import_react.useState("ALL");
	const [dataPlanId, setDataPlanId] = import_react.useState("");
	const [dataPhone, setDataPhone] = import_react.useState("");
	const [airtimeNetwork, setAirtimeNetwork] = import_react.useState("MTN");
	const [airtimePhone, setAirtimePhone] = import_react.useState("");
	const [airtimeAmount, setAirtimeAmount] = import_react.useState("500");
	const [cableProvider, setCableProvider] = import_react.useState("GOTV");
	const [cablePlanId, setCablePlanId] = import_react.useState("");
	const [smartCardNumber, setSmartCardNumber] = import_react.useState("");
	const [cableCustomerName, setCableCustomerName] = import_react.useState(null);
	const [cableValidating, setCableValidating] = import_react.useState(false);
	const [discoId, setDiscoId] = import_react.useState("1");
	const [meterType, setMeterType] = import_react.useState("PREPAID");
	const [meterNumber, setMeterNumber] = import_react.useState("");
	const [electricityAmount, setElectricityAmount] = import_react.useState("1000");
	const [meterInfo, setMeterInfo] = import_react.useState(null);
	const [meterValidating, setMeterValidating] = import_react.useState(false);
	const [examName, setExamName] = import_react.useState("WAEC");
	const [examQty, setExamQty] = import_react.useState(1);
	const loadCatalog = import_react.useCallback(async (forceRefresh = false) => {
		setLoading(true);
		setCatalogError("");
		try {
			const res = await apiRequest(`/api/customer/vtu/catalog${forceRefresh ? "?refresh=1" : ""}`);
			if (!res.ok) throw new Error("Could not load live VTU catalogue.");
			setCatalog(res);
		} catch (err) {
			setCatalogError(err instanceof Error ? err.message : "Unable to load VTU catalogue right now.");
		} finally {
			setLoading(false);
		}
	}, []);
	const loadOrders = import_react.useCallback(async () => {
		setOrdersLoading(true);
		try {
			const res = await apiRequest("/api/customer/vtu/history");
			if (res.ok) setOrders(res.orders || []);
		} catch {} finally {
			setOrdersLoading(false);
		}
	}, []);
	import_react.useEffect(() => {
		loadCatalog(false);
		loadOrders();
	}, [loadCatalog, loadOrders]);
	const networkDataPlans = import_react.useMemo(() => catalog?.dataPlans?.[dataNetwork] || [], [catalog, dataNetwork]);
	const planTypes = import_react.useMemo(() => {
		const set = /* @__PURE__ */ new Set();
		for (const p of networkDataPlans) if (p.plan_type) set.add(p.plan_type);
		return ["ALL", ...Array.from(set)];
	}, [networkDataPlans]);
	const filteredDataPlans = import_react.useMemo(() => dataTypeFilter === "ALL" ? networkDataPlans : networkDataPlans.filter((p) => p.plan_type === dataTypeFilter), [networkDataPlans, dataTypeFilter]);
	import_react.useEffect(() => {
		if (!filteredDataPlans.some((p) => String(p.id) === dataPlanId)) setDataPlanId(filteredDataPlans[0] ? String(filteredDataPlans[0].id) : "");
	}, [filteredDataPlans, dataPlanId]);
	const selectedDataPlan = filteredDataPlans.find((p) => String(p.id) === dataPlanId) || null;
	const cableBucket = import_react.useMemo(() => {
		if (!catalog) return [];
		if (cableProvider === "GOTV") return catalog.cablePlans.GOTV;
		if (cableProvider === "DSTV") return catalog.cablePlans.DSTV;
		return catalog.cablePlans.STARTIMES;
	}, [catalog, cableProvider]);
	import_react.useEffect(() => {
		if (!cableBucket.some((p) => String(p.id) === cablePlanId)) setCablePlanId(cableBucket[0] ? String(cableBucket[0].id) : "");
	}, [cableBucket, cablePlanId]);
	const selectedCablePlan = cableBucket.find((p) => String(p.id) === cablePlanId) || null;
	const selectedExamPrice = catalog?.examPrices?.[examName] || null;
	const handleValidateIuc = async () => {
		if (!/^\d{6,20}$/.test(smartCardNumber.trim())) {
			setFeedback({
				kind: "error",
				text: "Enter a valid smart card / IUC number first."
			});
			return;
		}
		setCableValidating(true);
		setCableCustomerName(null);
		setFeedback(null);
		try {
			const res = await apiRequest(`/api/customer/vtu/validate-iuc?cablename=${encodeURIComponent(cableProvider)}&smartCardNumber=${encodeURIComponent(smartCardNumber.trim())}`);
			if (res.valid && res.customerName) setCableCustomerName(res.customerName);
			else setFeedback({
				kind: "error",
				text: res.error || "Smart card number could not be verified."
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Smart card validation failed."
			});
		} finally {
			setCableValidating(false);
		}
	};
	const handleValidateMeter = async () => {
		if (!/^\d{6,20}$/.test(meterNumber.trim())) {
			setFeedback({
				kind: "error",
				text: "Enter a valid meter number first."
			});
			return;
		}
		setMeterValidating(true);
		setMeterInfo(null);
		setFeedback(null);
		try {
			const res = await apiRequest(`/api/customer/vtu/validate-meter?discoId=${encodeURIComponent(discoId)}&meterNumber=${encodeURIComponent(meterNumber.trim())}&meterType=${encodeURIComponent(meterType)}`);
			if (res.valid && res.customerName) setMeterInfo({
				name: res.customerName,
				address: res.address
			});
			else setFeedback({
				kind: "error",
				text: res.error || "Meter number could not be verified."
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Meter validation failed."
			});
		} finally {
			setMeterValidating(false);
		}
	};
	const submitPurchase = async (payload) => {
		if (submitLockRef.current) return;
		setFeedback(null);
		if (!catalog?.hasPin) {
			setFeedback({
				kind: "error",
				text: "Please set your 4-digit Transaction PIN in Account & PIN before making purchases."
			});
			return;
		}
		if (!/^\d{4}$/.test(transactionPin.trim())) {
			setFeedback({
				kind: "error",
				text: "Enter your 4-digit Transaction PIN to confirm this order."
			});
			return;
		}
		submitLockRef.current = true;
		setSubmitting(true);
		try {
			const res = await apiRequest("/api/customer/vtu/purchase", {
				method: "POST",
				body: JSON.stringify({
					...payload,
					transactionPin: transactionPin.trim(),
					idempotencyKey: generateIdempotencyKey("vtu")
				})
			});
			setTransactionPin("");
			await Promise.all([onBalanceChanged(), loadOrders()]);
			if (res.status === "pending") setFeedback({
				kind: "warning",
				text: res.message || "Order submitted and is processing with the provider.",
				reference: res.reference
			});
			else setFeedback({
				kind: "success",
				text: res.message || "Order completed successfully.",
				reference: res.reference,
				token: res.token,
				pins: res.pins
			});
		} catch (err) {
			await Promise.all([onBalanceChanged(), loadOrders()]);
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Order could not be completed."
			});
		} finally {
			submitLockRef.current = false;
			setSubmitting(false);
		}
	};
	const airtimePercent = catalog?.pricingRules?.airtimePercent ?? 0;
	const electricityFeeKobo = catalog?.pricingRules?.electricityFeeKobo ?? 0;
	const activeAmountKobo = subTab === "data" ? selectedDataPlan?.priceKobo || 0 : subTab === "airtime" ? (Number(airtimeAmount) || 0) > 0 ? Math.max(100, Math.round((Number(airtimeAmount) || 0) * 100 * (1 + airtimePercent / 100))) : 0 : subTab === "cable" ? selectedCablePlan?.priceKobo || 0 : subTab === "electricity" ? (Number(electricityAmount) || 0) > 0 ? (Number(electricityAmount) || 0) * 100 + electricityFeeKobo : 0 : subTab === "exam" ? (selectedExamPrice?.priceKobo || 0) * examQty : 0;
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-6",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-xs font-semibold uppercase tracking-[0.16em] text-[#0D5C2F]",
						children: "Virtual Purchases"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
						className: "mt-1 font-display text-2xl font-bold text-[#083D1F] sm:text-3xl",
						children: "Data, airtime & bill payments"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "mt-1 text-sm text-slate-600",
						children: "Instant top-ups funded directly from your SmartVarfy wallet."
					})
				] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: onGoToWallet,
						className: "inline-flex items-center gap-2 rounded-xl bg-[#0D5C2F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#083D1F]",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx(Wallet, { className: "h-4 w-4" }),
							" Balance: ",
							formatNaira(walletBalanceKobo)
						]
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: () => {
							loadCatalog(true);
							loadOrders();
						},
						disabled: loading,
						className: "inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(RefreshCw, { className: `h-3.5 w-3.5 ${loading ? "animate-spin" : ""}` }), " Refresh"]
					})]
				})]
			}),
			catalog && !catalog.hasPin && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-start gap-2.5",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, { className: "mt-0.5 h-5 w-5 shrink-0 text-amber-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: [
						"Set your 4-digit Transaction PIN in ",
						/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "Account & PIN" }),
						" before buying airtime, data, or bills."
					] })]
				}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: onGoToAccount,
					className: "rounded-lg bg-amber-900 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-800",
					children: "Set PIN"
				})]
			}),
			catalogError && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				role: "alert",
				className: "flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleAlert, { className: "mt-0.5 h-4 w-4 shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: catalogError })]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "flex flex-wrap gap-2 border-b border-slate-200 pb-2",
				children: [
					{
						id: "data",
						label: "Data Bundles",
						imageSrc: "/assets/services/data.png"
					},
					{
						id: "airtime",
						label: "Airtime",
						imageSrc: "/assets/services/airtime.png"
					},
					{
						id: "cable",
						label: "Cable TV",
						imageSrc: "/assets/services/cable.png"
					},
					{
						id: "electricity",
						label: "Electricity",
						imageSrc: "/assets/services/electricity.png"
					},
					{
						id: "exam",
						label: "Exam PINs · Coming Soon",
						imageSrc: "/assets/services/exam.png"
					},
					{
						id: "history",
						label: `My Orders (${orders.length})`,
						imageSrc: "/assets/services/vtu-orders.png"
					}
				].map((item) => {
					const active = subTab === item.id;
					return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: () => {
							setSubTab(item.id);
							setFeedback(null);
						},
						className: `inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${active ? "bg-[#083D1F] text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`,
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-white p-0.5 overflow-hidden",
							children: /* @__PURE__ */ import_jsx_runtime.jsx("img", {
								src: item.imageSrc,
								alt: "",
								className: "h-full w-full object-contain"
							})
						}), item.label]
					}, item.id);
				})
			}),
			subTab !== "history" && subTab !== "exam" ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "grid grid-cols-1 gap-5 lg:grid-cols-3",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2",
					children: [
						subTab === "data" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-4",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "text-xs font-semibold text-slate-700",
									children: "Network"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "mt-2 grid grid-cols-4 gap-2.5",
									children: [
										"MTN",
										"GLO",
										"AIRTEL",
										"9MOBILE"
									].map((net) => {
										const active = dataNetwork === net;
										return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => {
												setDataNetwork(net);
												setDataTypeFilter("ALL");
											},
											className: `flex flex-col items-center gap-1.5 rounded-xl border p-2.5 transition-all ${active ? "border-[#0D5C2F] bg-[#EEF6F1] ring-2 ring-[#0D5C2F]/25" : "border-slate-200 bg-white hover:bg-slate-50"}`,
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("img", {
												src: NETWORK_LOGOS[net],
												alt: net,
												className: "h-11 w-11 rounded-lg object-cover"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: `text-[11px] font-bold ${active ? "text-[#083D1F]" : "text-slate-600"}`,
												children: net === "9MOBILE" ? "9mobile" : net
											})]
										}, net);
									})
								})] }),
								planTypes.length > 2 && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "flex flex-wrap gap-1.5",
									children: planTypes.map((pt) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: () => setDataTypeFilter(pt),
										className: `rounded-lg px-2.5 py-1 text-[11px] font-semibold ${dataTypeFilter === pt ? "bg-[#083D1F] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`,
										children: pt
									}, pt))
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "block text-xs font-semibold text-slate-700",
									children: "Data plan"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("select", {
									value: dataPlanId,
									onChange: (e) => setDataPlanId(e.target.value),
									className: "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm",
									children: filteredDataPlans.map((p) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", {
										value: String(p.id),
										children: [
											p.plan,
											" · ",
											p.plan_type,
											" (",
											p.month_validate,
											") — ",
											formatNaira(p.priceKobo)
										]
									}, p.id))
								})] }),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "block text-xs font-semibold text-slate-700",
									children: "Recipient phone number"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "tel",
									inputMode: "numeric",
									maxLength: 11,
									placeholder: "08012345678",
									value: dataPhone,
									onChange: (e) => setDataPhone(e.target.value.replace(/\D/g, "")),
									className: "mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm font-mono"
								})] })
							]
						}),
						subTab === "airtime" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-4",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "text-xs font-semibold text-slate-700",
									children: "Network"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "mt-2 grid grid-cols-4 gap-2.5",
									children: [
										"MTN",
										"GLO",
										"AIRTEL",
										"9MOBILE"
									].map((net) => {
										const active = airtimeNetwork === net;
										return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => setAirtimeNetwork(net),
											className: `flex flex-col items-center gap-1.5 rounded-xl border p-2.5 transition-all ${active ? "border-[#0D5C2F] bg-[#EEF6F1] ring-2 ring-[#0D5C2F]/25" : "border-slate-200 bg-white hover:bg-slate-50"}`,
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("img", {
												src: NETWORK_LOGOS[net],
												alt: net,
												className: "h-11 w-11 rounded-lg object-cover"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: `text-[11px] font-bold ${active ? "text-[#083D1F]" : "text-slate-600"}`,
												children: net === "9MOBILE" ? "9mobile" : net
											})]
										}, net);
									})
								})] }),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "block text-xs font-semibold text-slate-700",
									children: "Recipient phone number"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "tel",
									inputMode: "numeric",
									maxLength: 11,
									placeholder: "08012345678",
									value: airtimePhone,
									onChange: (e) => setAirtimePhone(e.target.value.replace(/\D/g, "")),
									className: "mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm font-mono"
								})] }),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("label", {
										className: "block text-xs font-semibold text-slate-700",
										children: "Amount (₦)"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "number",
										min: 50,
										max: 5e4,
										value: airtimeAmount,
										onChange: (e) => setAirtimeAmount(e.target.value),
										className: "mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm font-mono"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "mt-2 flex flex-wrap gap-2",
										children: [
											"100",
											"200",
											"500",
											"1000",
											"2000",
											"5000"
										].map((preset) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => setAirtimeAmount(preset),
											className: "rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50",
											children: ["₦", Number(preset).toLocaleString("en-NG")]
										}, preset))
									})
								] })
							]
						}),
						subTab === "cable" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-4",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "text-xs font-semibold text-slate-700",
									children: "Cable provider"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
									className: "mt-2 grid grid-cols-3 gap-3",
									children: [
										{
											code: "DSTV",
											label: "DStv"
										},
										{
											code: "GOTV",
											label: "GOtv"
										},
										{
											code: "STARTIME",
											label: "StarTimes"
										}
									].map((item) => {
										const active = cableProvider === item.code;
										return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => {
												setCableProvider(item.code);
												setCableCustomerName(null);
											},
											className: `flex flex-col items-center gap-1.5 rounded-xl border p-3 transition-all ${active ? "border-[#0D5C2F] bg-[#EEF6F1] ring-2 ring-[#0D5C2F]/25" : "border-slate-200 bg-white hover:bg-slate-50"}`,
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("img", {
												src: CABLE_LOGOS[item.code],
												alt: item.label,
												className: "h-12 w-12 rounded-lg object-cover"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: `text-xs font-bold ${active ? "text-[#083D1F]" : "text-slate-600"}`,
												children: item.label
											})]
										}, item.code);
									})
								})] }),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "block text-xs font-semibold text-slate-700",
									children: "Package"
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
									value: cablePlanId,
									onChange: (e) => setCablePlanId(e.target.value),
									className: "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm",
									children: [cableBucket.map((p) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", {
										value: String(p.id),
										children: [
											p.package,
											" — ",
											formatNaira(p.priceKobo)
										]
									}, p.id)), cableBucket.length === 0 && /* @__PURE__ */ import_jsx_runtime.jsx("option", {
										value: "",
										children: "No packages currently available"
									})]
								})] }),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("label", {
										className: "block text-xs font-semibold text-slate-700",
										children: "Smart card / IUC number"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "mt-1.5 flex gap-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											inputMode: "numeric",
											placeholder: "Enter smart card number",
											value: smartCardNumber,
											onChange: (e) => {
												setSmartCardNumber(e.target.value.replace(/\D/g, ""));
												setCableCustomerName(null);
											},
											className: "min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 py-3 text-sm font-mono"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => void handleValidateIuc(),
											disabled: cableValidating,
											className: "rounded-xl border border-[#0D5C2F] px-4 text-xs font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] disabled:opacity-60",
											children: cableValidating ? "Checking…" : "Verify"
										})]
									}),
									cableCustomerName && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "mt-2 text-xs font-semibold text-emerald-700",
										children: ["Verified: ", cableCustomerName]
									})
								] })
							]
						}),
						subTab === "electricity" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-4",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "grid grid-cols-1 gap-3 sm:grid-cols-2",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
										className: "block text-xs font-semibold text-slate-700",
										children: "Distribution company"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("select", {
										value: discoId,
										onChange: (e) => {
											setDiscoId(e.target.value);
											setMeterInfo(null);
										},
										className: "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm",
										children: (catalog?.discos || []).map((d) => /* @__PURE__ */ import_jsx_runtime.jsx("option", {
											value: String(d.id),
											children: d.name
										}, d.id))
									})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
										className: "block text-xs font-semibold text-slate-700",
										children: "Meter type"
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
										value: meterType,
										onChange: (e) => {
											setMeterType(e.target.value);
											setMeterInfo(null);
										},
										className: "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("option", {
											value: "PREPAID",
											children: "Prepaid"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("option", {
											value: "POSTPAID",
											children: "Postpaid"
										})]
									})] })]
								}),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("label", {
										className: "block text-xs font-semibold text-slate-700",
										children: "Meter number"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "mt-1.5 flex gap-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											inputMode: "numeric",
											placeholder: "Enter meter number",
											value: meterNumber,
											onChange: (e) => {
												setMeterNumber(e.target.value.replace(/\D/g, ""));
												setMeterInfo(null);
											},
											className: "min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 py-3 text-sm font-mono"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => void handleValidateMeter(),
											disabled: meterValidating,
											className: "rounded-xl border border-[#0D5C2F] px-4 text-xs font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] disabled:opacity-60",
											children: meterValidating ? "Checking…" : "Verify"
										})]
									}),
									meterInfo && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "mt-2 text-xs font-semibold text-emerald-700",
										children: [
											"Verified: ",
											meterInfo.name,
											meterInfo.address ? ` · ${meterInfo.address}` : ""
										]
									})
								] }),
								/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "block text-xs font-semibold text-slate-700",
									children: "Amount (₦)"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
									type: "number",
									min: 500,
									max: 1e5,
									value: electricityAmount,
									onChange: (e) => setElectricityAmount(e.target.value),
									className: "mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm font-mono"
								})] })
							]
						}),
						false
					]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "space-y-4",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl bg-[#EEF6F1] p-4",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "text-xs font-medium text-slate-600",
										children: "Total charge (server-verified)"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "mt-1 font-mono text-2xl font-bold text-[#083D1F] tabular-nums",
										children: formatNaira(activeAmountKobo)
									}),
									subTab === "airtime" && airtimePercent !== 0 && /* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "mt-1 text-[11px] font-medium text-[#0D5C2F]",
										children: airtimePercent < 0 ? `Includes ${Math.abs(airtimePercent)}% airtime discount` : `Includes ${airtimePercent}% service fee`
									}),
									subTab === "electricity" && electricityFeeKobo > 0 && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "mt-1 text-[11px] font-medium text-[#0D5C2F]",
										children: [
											"Includes ",
											formatNaira(electricityFeeKobo),
											" service fee"
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "mt-1 text-xs text-slate-500",
										children: ["Wallet balance: ", formatNaira(walletBalanceKobo)]
									})
								]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
								className: "block text-xs font-semibold text-slate-700",
								children: "4-digit Transaction PIN"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "password",
								inputMode: "numeric",
								maxLength: 4,
								placeholder: "••••",
								value: transactionPin,
								onChange: (e) => setTransactionPin(e.target.value.replace(/\D/g, "")),
								className: "mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-center font-mono text-lg tracking-[0.4em]"
							})] })]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							"data-inline-notice": "custom",
							disabled: submitting || activeAmountKobo <= 0 || !catalog,
							onClick: () => {
								if (subTab === "data") submitPurchase({
									serviceType: "data",
									network: dataNetwork,
									phone: dataPhone.trim(),
									planId: Number(dataPlanId)
								});
								else if (subTab === "airtime") submitPurchase({
									serviceType: "airtime",
									network: airtimeNetwork,
									phone: airtimePhone.trim(),
									amountNaira: Number(airtimeAmount)
								});
								else if (subTab === "cable") submitPurchase({
									serviceType: "cable",
									cablename: cableProvider,
									planId: Number(cablePlanId),
									smartCardNumber: smartCardNumber.trim()
								});
								else if (subTab === "electricity") submitPurchase({
									serviceType: "electricity",
									discoId: Number(discoId),
									meterNumber: meterNumber.trim(),
									meterType,
									amountNaira: Number(electricityAmount)
								});
								else if (subTab === "exam") submitPurchase({
									serviceType: "exam",
									examName,
									quantity: examQty
								});
							},
							className: "mt-5 w-full rounded-xl bg-[#0D5C2F] px-4 py-3.5 text-sm font-bold text-white hover:bg-[#083D1F] disabled:opacity-50",
							children: submitting ? "Processing order…" : `Pay ${formatNaira(activeAmountKobo)}`
						}),
						feedback && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
							role: feedback.kind === "error" ? "alert" : "status",
							"aria-live": "polite",
							className: `mt-3 rounded-xl border p-3.5 text-xs ${feedback.kind === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-950" : feedback.kind === "warning" ? "border-amber-200 bg-amber-50 text-amber-950" : "border-red-200 bg-red-50 text-red-950"}`,
							children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex items-start gap-2",
								children: [feedback.kind === "success" ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "mt-0.5 h-4 w-4 shrink-0 text-emerald-700" }) : feedback.kind === "warning" ? /* @__PURE__ */ import_jsx_runtime.jsx(Clock3, { className: "mt-0.5 h-4 w-4 shrink-0 text-amber-700" }) : /* @__PURE__ */ import_jsx_runtime.jsx(CircleAlert, { className: "mt-0.5 h-4 w-4 shrink-0 text-red-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "min-w-0 flex-1 space-y-1",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "font-semibold leading-snug",
											children: feedback.text
										}),
										feedback.reference && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "text-[11px] opacity-80",
											children: ["Reference: ", feedback.reference]
										}),
										feedback.token && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "mt-1.5 rounded-lg bg-white/90 px-2.5 py-1.5 font-mono text-xs font-bold text-[#083D1F]",
											children: ["Token: ", feedback.token]
										}),
										feedback.pins && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "mt-1.5 rounded-lg bg-white/90 px-2.5 py-1.5 font-mono text-xs font-bold text-[#083D1F]",
											children: ["PIN: ", feedback.pins]
										})
									]
								})]
							})
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-2.5 text-center text-[11px] text-slate-500",
							children: "Failed orders are automatically refunded to your wallet."
						})
					]
				})]
			}) : subTab === "exam" ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
					className: "font-display text-lg font-bold",
					children: "Result Checker PINs are coming soon"
				}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "mt-2 text-sm leading-6",
					children: "WAEC, NECO and NABTEB PIN purchases will be enabled after Megadata4u confirms the official endpoint and response format. No payment can be made for this service yet."
				})]
			}) : /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-2xl border border-slate-200 bg-white p-5",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center justify-between gap-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
						className: "font-semibold text-[#083D1F]",
						children: "Your VTU orders & refunds"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => void loadOrders(),
						disabled: ordersLoading,
						className: "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50",
						children: ordersLoading ? "Loading…" : "Refresh"
					})]
				}), orders.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "mt-4 text-sm text-slate-500",
					children: "No VTU orders yet. Buy airtime, data, cable TV, electricity, or exam PINs to see them here."
				}) : /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "mt-4 space-y-2",
					children: orders.map((order) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-start justify-between gap-3 rounded-xl bg-slate-50 p-3.5 text-xs",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "font-semibold text-slate-900",
								children: order.description
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
								className: "mt-0.5 text-slate-500",
								children: [
									"Ref: ",
									order.reference,
									" · ",
									formatDateTime(order.createdAt)
								]
							}),
							typeof order.metadataJson?.["token"] === "string" && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
								className: "mt-1 font-mono font-semibold text-[#083D1F]",
								children: ["Token: ", order.metadataJson["token"]]
							}),
							typeof order.metadataJson?.["pins"] === "string" && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
								className: "mt-1 font-mono font-semibold text-[#083D1F]",
								children: ["PIN: ", order.metadataJson["pins"]]
							})
						] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "text-right",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
								className: `font-mono text-sm font-bold ${order.type === "refund" ? "text-emerald-700" : "text-slate-900"}`,
								children: [order.type === "refund" ? "+" : "-", formatNaira(order.amountKobo)]
							}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: `mt-0.5 font-semibold uppercase ${order.status === "completed" ? "text-emerald-700" : order.status === "pending" ? "text-amber-700" : "text-red-700"}`,
								children: order.status
							})]
						})]
					}, order.id))
				})]
			})
		]
	});
};
// src/components/CentralProviderWalletPanel.tsx
var CentralProviderWalletPanel = ({ walletBalanceKobo, hideBalance, onToggleHideBalance, onFundWallet, onFundingHistory, onRefreshWallet, loadingWallet = false }) => {
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "rounded-2xl bg-[#083D1F] text-white p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4",
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "space-y-1",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex items-center gap-2 text-xs text-emerald-200/90 font-medium",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx(Wallet, { className: "w-4 h-4" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Available Wallet Balance" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: onToggleHideBalance,
						"aria-label": hideBalance ? "Show balance" : "Hide balance",
						className: "p-1 rounded hover:bg-white/10 text-emerald-100",
						children: hideBalance ? /* @__PURE__ */ import_jsx_runtime.jsx(Eye, { className: "w-3.5 h-3.5" }) : /* @__PURE__ */ import_jsx_runtime.jsx(EyeOff, { className: "w-3.5 h-3.5" })
					})
				]
			}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
				className: "font-mono text-2xl sm:text-3xl font-bold tracking-tight tabular-nums",
				children: hideBalance ? "••••••" : formatNaira(walletBalanceKobo)
			})]
		}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "flex flex-wrap items-center gap-2",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: onFundWallet,
					className: "rounded-lg bg-white text-[#0D5C2F] hover:bg-emerald-50 px-4 py-2 text-xs font-bold transition-colors",
					children: "Fund Wallet"
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: onFundingHistory,
					className: "inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(History, { className: "w-3.5 h-3.5" }), "History"]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: () => void onRefreshWallet(),
					disabled: loadingWallet,
					"aria-label": "Refresh wallet balance",
					className: "inline-flex items-center justify-center rounded-lg border border-white/25 bg-white/10 hover:bg-white/15 p-2 text-white disabled:opacity-60 transition-colors",
					children: /* @__PURE__ */ import_jsx_runtime.jsx(RefreshCw, { className: `w-3.5 h-3.5 ${loadingWallet ? "animate-spin" : ""}` })
				})
			]
		})]
	});
};
// src/components/NinModificationPanel.tsx
function readFileAsBase64(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => {
			resolve(typeof reader.result === "string" ? reader.result : "");
		};
		reader.onerror = () => reject(/* @__PURE__ */ new Error("Could not read the selected file."));
		reader.readAsDataURL(file);
	});
}
function formatFileSize(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / 1048576).toFixed(2)} MB`;
}
function prettyFieldLabel(key) {
	return {
		newDob: "New Date of Birth",
		email: "Email Address",
		newSurname: "New Surname",
		newFirstName: "New First Name",
		newMiddleName: "New Middle Name",
		newPhone: "New Phone Number",
		newAddress: "New Address",
		newState: "New State",
		newLga: "New LGA",
		newTown: "New Town",
		newCity: "New City",
		newPostalCode: "New Postal Code",
		newGender: "New Gender",
		fullName: "Full Name",
		wrongDob: "Wrong DOB",
		correctDob: "Correct DOB",
		lga: "LGA",
		placeOfBirth: "Place of Birth / Village",
		motherFullName: "Mother's Full Name",
		fatherFullName: "Father's Full Name",
		firstName: "Firstname",
		middleName: "Middlename",
		surname: "Surname",
		stateOfOrigin: "State of Origin",
		lgaOfOrigin: "LGA of Origin",
		townOfOrigin: "Town of Origin",
		stateOfBirth: "State of Birth",
		lgaOfBirth: "LGA of Birth",
		stateOfResidence: "State of Residence",
		lgaOfResidence: "LGA of Residence",
		townOfResidence: "Town of Residence",
		residenceAddress: "Residence Address",
		workAddress: "Work Address",
		maritalStatus: "Marital Status",
		educationLevel: "Highest Level of Education",
		occupation: "Occupation",
		religion: "Religion",
		fatherSurname: "Father's Surname",
		fatherFirstName: "Father's First Name",
		fatherStateOfOrigin: "Father's State of Origin",
		fatherLgaOfOrigin: "Father's LGA of Origin",
		fatherTownOfOrigin: "Father's Town of Origin",
		motherSurname: "Mother's Surname",
		motherFirstName: "Mother's First Name",
		motherMaidenName: "Mother's Maiden Name",
		motherStateOfOrigin: "Mother's State of Origin",
		motherLgaOfOrigin: "Mother's LGA of Origin",
		motherTownOfOrigin: "Mother's Town of Origin"
	}[key] || key;
}
var inputCls = "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D5C2F] focus:outline-none focus:ring-2 focus:ring-[#0D5C2F]/15";
function extractPricesMap(payload) {
	if (!payload || typeof payload !== "object") return {
		pricesKobo: {},
		affidavitFeeKobo: null
	};
	const root = payload;
	const source = (root["data"] && typeof root["data"] === "object" ? root["data"] : null) || (root["pricing"] && typeof root["pricing"] === "object" ? root["pricing"] : null) || (root["catalog"] && typeof root["catalog"] === "object" ? root["catalog"] : null) || root;
	const rawMap = (source["pricesKobo"] && typeof source["pricesKobo"] === "object" ? source["pricesKobo"] : null) || (root["pricesKobo"] && typeof root["pricesKobo"] === "object" ? root["pricesKobo"] : null) || (source["prices"] && typeof source["prices"] === "object" ? source["prices"] : null);
	const normalized = {};
	if (rawMap && !Array.isArray(rawMap)) for (const [k, v] of Object.entries(rawMap)) {
		const num = typeof v === "string" ? Number(v.trim()) : Number(v);
		if (Number.isFinite(num) && num > 0) normalized[k] = Math.round(num);
	}
	const rawFee = source["affidavitAssistanceFeeKobo"] ?? root["affidavitAssistanceFeeKobo"];
	const parsedFee = rawFee !== void 0 && rawFee !== null ? Number(rawFee) : NaN;
	return {
		pricesKobo: normalized,
		affidavitFeeKobo: Number.isFinite(parsedFee) && parsedFee >= 0 ? Math.round(parsedFee) : null
	};
}
var NinModificationPanel = ({ initialMode = "standard", walletBalanceKobo, hasTransactionPin, ninVerifyPriceKobo, initialPricesKobo, onRefreshWallet, onGoToWallet, onGoToAccountPin, onGoToNinValidation, onBack }) => {
	const [mode, setMode] = import_react.useState(initialMode);
	const seedPrices = import_react.useMemo(() => {
		const out = {};
		if (initialPricesKobo) for (const [k, v] of Object.entries(initialPricesKobo)) {
			const num = Number(v);
			if (Number.isFinite(num) && num > 0) out[k] = Math.round(num);
		}
		return out;
	}, [initialPricesKobo]);
	const [pricesKobo, setPricesKobo] = import_react.useState(seedPrices);
	const [catalogStatus, setCatalogStatus] = import_react.useState("loading");
	const [catalogError, setCatalogError] = import_react.useState(null);
	const [affidavitFeeKobo, setAffidavitFeeKobo] = import_react.useState(0);
	const catalogLoaded = catalogStatus === "ready";
	const catalogRetryRef = import_react.useRef(false);
	const [standardKey, setStandardKey] = import_react.useState("dob");
	const [dobGapKey, setDobGapKey] = import_react.useState("dob_gap_6_9");
	const [delinkKey, setDelinkKey] = import_react.useState("delink_dob");
	const [unlinkKey, setUnlinkKey] = import_react.useState("delink_email");
	const [nin, setNin] = import_react.useState("");
	const [fields, setFields] = import_react.useState({});
	const [agreeSelfService, setAgreeSelfService] = import_react.useState(false);
	const [requestAffidavitAssistance, setRequestAffidavitAssistance] = import_react.useState(false);
	const [uploadFile, setUploadFile] = import_react.useState(null);
	const [transactionPin, setTransactionPin] = import_react.useState("");
	const fileInputRef = import_react.useRef(null);
	const [submitting, setSubmitting] = import_react.useState(false);
	const [errorMsg, setErrorMsg] = import_react.useState(null);
	const [successMsg, setSuccessMsg] = import_react.useState(null);
	const [records, setRecords] = import_react.useState([]);
	const [loadingHistory, setLoadingHistory] = import_react.useState(false);
	const [previewRecord, setPreviewRecord] = import_react.useState(null);
	const [loadingPreview, setLoadingPreview] = import_react.useState(false);
	const [showNinCheckPrompt, setShowNinCheckPrompt] = import_react.useState(false);
	const [ninCheckPin, setNinCheckPin] = import_react.useState("");
	const [verifyingNin, setVerifyingNin] = import_react.useState(false);
	const [noRecordCount, setNoRecordCount] = import_react.useState(0);
	const [ninCheckState, setNinCheckState] = import_react.useState({ kind: "idle" });
	const loadCatalog = import_react.useCallback(async (isRetry = false) => {
		if (!isRetry) setCatalogStatus((prev) => prev === "ready" ? "ready" : "loading");
		try {
			const extracted = extractPricesMap(await apiRequest("/api/customer/nin-modification/catalog"));
			if (Object.keys(extracted.pricesKobo).length === 0) throw new Error("Saved NIN modification prices are unavailable.");
			setPricesKobo(extracted.pricesKobo);
			if (extracted.affidavitFeeKobo !== null) setAffidavitFeeKobo(extracted.affidavitFeeKobo);
			catalogRetryRef.current = false;
			setCatalogStatus("ready");
			setCatalogError(null);
			setErrorMsg((current) => current === "Unable to load current NIN modification prices. Refresh and try again." ? null : current);
		} catch (err) {
			if (!isRetry && !catalogRetryRef.current) {
				catalogRetryRef.current = true;
				window.setTimeout(() => {
					loadCatalog(true);
				}, 1200);
				return;
			}
			const message = err instanceof Error && err.message.trim() ? err.message : "Unable to load current NIN modification prices. Please retry.";
			setCatalogStatus("error");
			setCatalogError(message);
		}
	}, []);
	const loadHistory = import_react.useCallback(async () => {
		setLoadingHistory(true);
		try {
			const res = await apiRequest(`/api/customer/nin-modification/history?mode=${encodeURIComponent(mode)}`);
			setRecords(res.records || []);
		} catch {} finally {
			setLoadingHistory(false);
		}
	}, [mode]);
	import_react.useEffect(() => {
		loadCatalog();
		const onFocus = () => {
			loadCatalog();
		};
		const refreshId = window.setInterval(() => void loadCatalog(), 3e4);
		window.addEventListener("focus", onFocus);
		return () => {
			window.clearInterval(refreshId);
			window.removeEventListener("focus", onFocus);
		};
	}, [loadCatalog]);
	import_react.useEffect(() => {
		loadHistory();
	}, [loadHistory]);
	const getPriceKobo = import_react.useCallback((key) => {
		const savedPrice = pricesKobo[key];
		if (typeof savedPrice === "number" && savedPrice > 0) return savedPrice;
		return 0;
	}, [pricesKobo]);
	const getMinPositivePrice = import_react.useCallback((keys) => {
		const valid = keys.map((k) => getPriceKobo(k)).filter((p) => p > 0);
		return valid.length > 0 ? Math.min(...valid) : null;
	}, [getPriceKobo]);
	const formatSavedPrice = import_react.useCallback((key) => {
		const price = getPriceKobo(key);
		if (price > 0) return formatNinModPrice(price);
		if (catalogStatus === "error") return "Unavailable";
		return "Loading…";
	}, [catalogStatus, getPriceKobo]);
	const activeServiceKey = mode === "standard" ? standardKey : mode === "dob_gap" ? dobGapKey : mode === "delink_mod" ? delinkKey : mode === "self_unlinking" ? unlinkKey : NIN_MOD_ATTESTATION_OPTION.key;
	const activeOption = import_react.useMemo(() => findNinModOption(activeServiceKey), [activeServiceKey]);
	const totalChargeKobo = import_react.useMemo(() => {
		const base = getPriceKobo(activeServiceKey);
		if (mode === "attestation" && requestAffidavitAssistance) return base + affidavitFeeKobo;
		return base;
	}, [
		activeServiceKey,
		affidavitFeeKobo,
		getPriceKobo,
		mode,
		requestAffidavitAssistance
	]);
	const switchMode = (next) => {
		setMode(next);
		setFields({});
		setUploadFile(null);
		setAgreeSelfService(false);
		setRequestAffidavitAssistance(false);
		setErrorMsg(null);
		setSuccessMsg(null);
		if (fileInputRef.current) fileInputRef.current.value = "";
		loadCatalog();
	};
	const setField = (key, value) => {
		setFields((prev) => ({
			...prev,
			[key]: value
		}));
	};
	const handleFileChange = async (e, fieldLabel) => {
		setErrorMsg(null);
		const file = e.target.files?.[0];
		if (!file) {
			setUploadFile(null);
			return;
		}
		if (file.size > 5242880) {
			setErrorMsg("File is too large. Maximum allowed size is 5 MB.");
			e.target.value = "";
			setUploadFile(null);
			return;
		}
		try {
			const dataBase64 = await readFileAsBase64(file);
			setUploadFile({
				fieldLabel,
				fileName: file.name,
				mimeType: file.type || "application/octet-stream",
				sizeBytes: file.size,
				dataBase64
			});
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : "Unable to read selected file.");
			setUploadFile(null);
		}
	};
	const handleSubmit = async (e) => {
		e.preventDefault();
		setErrorMsg(null);
		setSuccessMsg(null);
		if (!/^\d{11}$/.test(nin)) {
			setErrorMsg("Enter a valid 11-digit NIN number.");
			return;
		}
		if (mode === "standard" && !agreeSelfService) {
			setErrorMsg("Please toggle the agreement that this submission does not have an existing account on self service.");
			return;
		}
		if ((mode === "standard" || mode === "delink_mod") && activeOption?.requiresAttestationFile && !uploadFile) {
			setErrorMsg("Please attach your Attestation Certificate (PDF, JPG, PNG, or another image format).");
			return;
		}
		if (mode === "self_unlinking") {
			const email = (fields["email"] || "").trim();
			if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
				setErrorMsg("Enter a valid email address for delinking or recovery.");
				return;
			}
		}
		if (mode === "attestation" && !requestAffidavitAssistance && !uploadFile) {
			setErrorMsg(`Please upload your Age Declaration / Court Affidavit, or tick the box to request assistance for ${catalogLoaded ? formatNinModPrice(affidavitFeeKobo) : "Loading…"}.`);
			return;
		}
		if (!hasTransactionPin) {
			setErrorMsg("Set up your 4-digit Transaction PIN in Account & PIN before submitting.");
			return;
		}
		if (!/^\d{4}$/.test(transactionPin)) {
			setErrorMsg("Enter your 4-digit Transaction PIN.");
			return;
		}
		if (walletBalanceKobo < totalChargeKobo) {
			setErrorMsg(`Insufficient wallet balance. You need ${formatNaira(totalChargeKobo)}. Please fund your wallet first.`);
			return;
		}
		setSubmitting(true);
		try {
			const res = await apiRequest("/api/customer/nin-modification/submit", {
				method: "POST",
				body: JSON.stringify({
					mode,
					serviceKey: activeServiceKey,
					nin,
					fields,
					agreeNoExistingSelfService: agreeSelfService,
					requestAffidavitAssistance: mode === "attestation" && requestAffidavitAssistance,
					attachments: uploadFile ? [uploadFile] : [],
					transactionPin,
					idempotencyKey: generateIdempotencyKey("ninmod")
				})
			});
			const resolvedTrackingId = res.trackingId?.trim() || (res.reference ? `NMT-${res.reference.replace(/^NT-VER-/, "")}` : "");
			const confirmation = `${res.message} Tracking ID: ${resolvedTrackingId || "please check NIN Modification History"}.`;
			setSuccessMsg(confirmation);
			showToast({
				kind: "success",
				text: confirmation
			});
			setNin("");
			setFields({});
			setUploadFile(null);
			setAgreeSelfService(false);
			setRequestAffidavitAssistance(false);
			setTransactionPin("");
			if (fileInputRef.current) fileInputRef.current.value = "";
			await Promise.all([onRefreshWallet(), loadHistory()]);
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Unable to submit request. Please try again.";
			setErrorMsg(msg);
			showToast({
				kind: "error",
				text: msg
			});
		} finally {
			setSubmitting(false);
		}
	};
	const handleNinInputChange = (rawValue) => {
		const cleaned = rawValue.replace(/\D/g, "").slice(0, 11);
		setNin(cleaned);
		if (ninCheckState.kind !== "idle" && ninCheckState.nin !== cleaned) setNinCheckState({ kind: "idle" });
	};
	const handleOpenNinCheck = () => {
		if (!/^\d{11}$/.test(nin)) {
			showToast({
				kind: "error",
				text: "Enter a valid 11-digit NIN number first before verifying."
			});
			return;
		}
		if (!hasTransactionPin) {
			showToast({
				kind: "error",
				text: "Set up your 4-digit Transaction PIN in Account & PIN to verify a NIN."
			});
			return;
		}
		setNinCheckPin((prev) => prev || transactionPin);
		setShowNinCheckPrompt((prev) => !prev);
	};
	const handleRunNinPrecheck = async () => {
		if (!/^\d{11}$/.test(nin)) {
			showToast({
				kind: "error",
				text: "Enter a valid 11-digit NIN number."
			});
			return;
		}
		if (!/^\d{4}$/.test(ninCheckPin)) {
			showToast({
				kind: "error",
				text: "Enter your 4-digit Transaction PIN to authorize verification."
			});
			return;
		}
		if (walletBalanceKobo < ninVerifyPriceKobo) {
			showToast({
				kind: "error",
				text: `Insufficient wallet balance. You need ${formatNaira(ninVerifyPriceKobo)} for NIN verification.`
			});
			return;
		}
		setVerifyingNin(true);
		try {
			const res = await apiRequest("/api/customer/verifications", {
				method: "POST",
				body: JSON.stringify({
					serviceCode: "nin_verify",
					fields: { nin },
					consentAccepted: true,
					consentPurpose: "Optional NIN pre-check prior to modification submission",
					slipType: "regular",
					verificationMethod: "nin",
					transactionPin: ninCheckPin,
					idempotencyKey: generateIdempotencyKey("ninpre")
				})
			});
			await onRefreshWallet();
			if (res.status === "succeeded") {
				const d = res.authorizedData || {};
				const pick = (...keys) => {
					for (const k of keys) {
						const v = d[k];
						if (typeof v === "string" && v.trim()) return v.trim();
					}
					return "";
				};
				const fullName = pick("fullName", "full_name") || [
					pick("surname", "lastName", "last_name"),
					pick("firstname", "firstName", "first_name"),
					pick("middlename", "middleName", "middle_name")
				].filter(Boolean).join(" ") || "Name returned on slip";
				const dateOfBirth = pick("dateOfBirth", "date_of_birth", "birthdate") || "Not returned";
				setNoRecordCount(0);
				setShowNinCheckPrompt(false);
				setNinCheckPin("");
				setNinCheckState({
					kind: "valid",
					nin,
					fullName,
					dateOfBirth,
					reference: res.reference
				});
				showToast({
					kind: "success",
					text: "NIN verified! Confirm the name and date of birth below."
				});
			} else {
				const msg = res.errorMessage || res.error || "Verification is awaiting confirmation. Check History before retrying.";
				setNinCheckState({
					kind: "error",
					nin,
					message: msg
				});
				setShowNinCheckPrompt(false);
			}
		} catch (err) {
			await onRefreshWallet();
			const msg = err instanceof Error ? err.message : "Unable to verify NIN right now.";
			if (/no record|not found|does not exist|invalid nin|no match|no data/i.test(msg)) {
				const nextAttempt = noRecordCount + 1;
				setNoRecordCount(nextAttempt);
				setNinCheckState({
					kind: "no_record",
					nin,
					message: msg,
					attempt: nextAttempt
				});
			} else setNinCheckState({
				kind: "error",
				nin,
				message: msg
			});
			setShowNinCheckPrompt(false);
			setNinCheckPin("");
		} finally {
			setVerifyingNin(false);
		}
	};
	const renderNinPrecheckButton = () => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "flex flex-wrap items-center gap-2 pt-1",
		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
			type: "button",
			onClick: handleOpenNinCheck,
			disabled: verifyingNin,
			className: "inline-flex items-center gap-1.5 rounded-lg border border-[#0D5C2F]/35 bg-[#EEF6F1] hover:bg-[#DFEFE5] px-3 py-1.5 text-xs font-semibold text-[#083D1F] transition-colors disabled:opacity-60",
			children: [
				verifyingNin ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(SearchCheck, { className: "w-3.5 h-3.5 text-[#0D5C2F]" }),
				"Verify NIN (Optional · ",
				formatNaira(ninVerifyPriceKobo),
				")"
			]
		}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
			className: "text-[11px] text-slate-500",
			children: "Optional check for valid name, DOB & record status before submitting."
		})]
	});
	const renderNinPrecheckDetails = () => /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
		showNinCheckPrompt && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "rounded-xl border border-[#C6E0D0] bg-[#F4FAF6] p-3.5 space-y-2.5 text-xs",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-start justify-between gap-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "font-semibold text-[#083D1F]",
						children: [
							"Verify NIN ",
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "font-mono",
								children: nin
							}),
							" for",
							" ",
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "font-mono text-[#0D5C2F]",
								children: formatNaira(ninVerifyPriceKobo)
							})
						]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => setShowNinCheckPrompt(false),
						"aria-label": "Close NIN verification prompt",
						className: "text-slate-400 hover:text-slate-700",
						children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-4 h-4" })
					})]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "text-[11px] text-slate-600",
					children: "Exact NIN Verification fee will be charged only if the record is found. Enter your 4-digit Transaction PIN to confirm:"
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsx("input", {
							type: "password",
							inputMode: "numeric",
							maxLength: 4,
							value: ninCheckPin,
							onChange: (e) => setNinCheckPin(e.target.value.replace(/\D/g, "").slice(0, 4)),
							placeholder: "4-digit PIN",
							"aria-label": "Transaction PIN for NIN verification",
							className: "w-32 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm tracking-[0.25em] text-center focus:border-[#0D5C2F] focus:outline-none"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							disabled: verifyingNin || !/^\d{4}$/.test(ninCheckPin),
							onClick: () => void handleRunNinPrecheck(),
							className: "inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60",
							children: [verifyingNin ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, { className: "w-3.5 h-3.5" }), verifyingNin ? "Checking…" : `Confirm & Verify (${formatNaira(ninVerifyPriceKobo)})`]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => setShowNinCheckPrompt(false),
							className: "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50",
							children: "Cancel"
						})
					]
				})
			]
		}),
		ninCheckState.kind === "valid" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs space-y-1.5",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex items-center justify-between gap-2",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
					className: "inline-flex items-center gap-1.5 font-bold text-emerald-900",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-4 h-4 text-emerald-600 shrink-0" }), "NIN Valid — Ready to Continue"]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
					className: "font-mono text-[10px] text-emerald-700",
					children: ["Ref: ", ninCheckState.reference]
				})]
			}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-lg bg-white/80 border border-emerald-200 px-3 py-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "block text-[10px] uppercase tracking-wide text-slate-500",
						children: "Full Name"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("strong", {
						className: "text-slate-900",
						children: ninCheckState.fullName
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "rounded-lg bg-white/80 border border-emerald-200 px-3 py-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "block text-[10px] uppercase tracking-wide text-slate-500",
						children: "Date of Birth"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("strong", {
						className: "font-mono text-slate-900",
						children: ninCheckState.dateOfBirth
					})]
				})]
			})]
		}),
		ninCheckState.kind === "no_record" && ninCheckState.attempt === 1 && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
				className: "font-bold flex items-center gap-1.5",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 text-amber-600 shrink-0" }), "No Record Found for this NIN"]
			}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
				className: "leading-relaxed",
				children: "Please carefully recheck the 11-digit NIN number and enter it again to retry verification. Your wallet was not charged for this failed lookup."
			})]
		}),
		ninCheckState.kind === "no_record" && ninCheckState.attempt >= 2 && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-950 space-y-2",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
					className: "font-bold flex items-center gap-1.5",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleX, { className: "w-4 h-4 text-red-600 shrink-0" }), "No Record Found Again — NIN Validation Required"]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
					className: "leading-relaxed",
					children: [
						"This NIN returned ",
						/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "No Record Found" }),
						" again. Please pay and submit it for ",
						/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "NIN Validation" }),
						" on SmartVarfy before submitting this modification request."
					]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: onGoToNinValidation,
					className: "inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-3.5 py-2 text-xs font-semibold text-white",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(SearchCheck, { className: "w-3.5 h-3.5" }), "Go to NIN Validation"]
				})
			]
		}),
		ninCheckState.kind === "error" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 space-y-1.5",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
					className: "font-bold flex items-center gap-1.5",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 text-red-600 shrink-0" }), "NIN Check Issue"]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "leading-relaxed",
					children: ninCheckState.message
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: onGoToNinValidation,
					className: "inline-flex items-center gap-1 font-semibold text-[#0D5C2F] underline",
					children: "Need to fix a suspended or invalid NIN? Submit for NIN Validation →"
				})
			]
		})
	] });
	const openPreview = async (reference) => {
		setLoadingPreview(true);
		try {
			const res = await apiRequest(`/api/customer/nin-modification/records/${encodeURIComponent(reference)}`);
			setPreviewRecord(res.record);
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to load record preview."
			});
		} finally {
			setLoadingPreview(false);
		}
	};
	const handleDownloadFile = async (url, fallbackName) => {
		try {
			await downloadAuthenticatedFile(url, fallbackName);
		} catch (err) {
			showToast({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to download file."
			});
		}
	};
	const renderDobFields = () => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsx("p", {
				className: "text-xs font-semibold text-red-600 leading-5",
				children: "*You are required to submit the details below for Change of Date Of Birth on Your National ID Card"
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "date",
				required: true,
				"aria-label": "Enter New Date of Birth",
				value: fields["newDob"] || "",
				onChange: (e) => setField("newDob", e.target.value),
				placeholder: "Enter New Date of Birth",
				className: inputCls
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "space-y-1.5",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
						className: "block text-xs font-semibold text-slate-700",
						children: ["Add Attestation Certificate (PDF, JPG, PNG, or image) ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "text-red-600",
							children: "*"
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
							ref: fileInputRef,
							type: "file",
							accept: ALLOWED_DOC_ACCEPT,
							onChange: (e) => void handleFileChange(e, "Attestation Certificate"),
							className: "text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0A4B26] max-w-full"
						}), uploadFile && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
							className: "inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx(FileText, { className: "w-3.5 h-3.5" }),
								uploadFile.fileName,
								" (",
								formatFileSize(uploadFile.sizeBytes),
								")",
								/* @__PURE__ */ import_jsx_runtime.jsx("button", {
									type: "button",
									onClick: () => {
										setUploadFile(null);
										if (fileInputRef.current) fileInputRef.current.value = "";
									},
									"aria-label": "Remove file",
									className: "text-slate-500 hover:text-red-600 ml-1",
									children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-3.5 h-3.5" })
								})
							]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-[11px] text-slate-500",
						children: "Accepted formats: PDF, JPG, JPEG, PNG, WebP, GIF, BMP, TIFF, HEIC (max 5 MB)."
					})
				]
			})
		]
	});
	const renderNameFields = () => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsx("p", {
				className: "text-xs font-semibold text-red-600 leading-5",
				children: "*You are required to submit the details below for Change of First Name, Last Name or Middle Name on Your National ID Card"
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "text",
				required: true,
				value: fields["newSurname"] || "",
				onChange: (e) => setField("newSurname", e.target.value),
				placeholder: "Enter New SurName",
				className: inputCls
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "text",
				required: true,
				value: fields["newFirstName"] || "",
				onChange: (e) => setField("newFirstName", e.target.value),
				placeholder: "Enter New First Name",
				className: inputCls
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "text",
				value: fields["newMiddleName"] || "",
				onChange: (e) => setField("newMiddleName", e.target.value),
				placeholder: "Enter New Middle Name optional",
				className: inputCls
			})
		]
	});
	const renderPhoneFields = () => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
			className: "text-xs font-semibold text-red-600 leading-5",
			children: "*You are required to submit the details below for Change of Phone Number on Your National ID Card"
		}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
			type: "tel",
			required: true,
			inputMode: "numeric",
			maxLength: 14,
			value: fields["newPhone"] || "",
			onChange: (e) => setField("newPhone", e.target.value.replace(/\D/g, "").slice(0, 14)),
			placeholder: "Enter New Phone",
			className: inputCls
		})]
	});
	const renderAddressFields = () => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsx("p", {
				className: "text-xs font-semibold text-red-600 leading-5",
				children: "*You are required to submit the details below for Change of Address on Your National ID Card"
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "text",
				required: true,
				value: fields["newAddress"] || "",
				onChange: (e) => setField("newAddress", e.target.value),
				placeholder: "Enter New Address",
				className: inputCls
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "text",
				required: true,
				value: fields["newState"] || "",
				onChange: (e) => setField("newState", e.target.value),
				placeholder: "Enter New State",
				className: inputCls
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "text",
				required: true,
				value: fields["newLga"] || "",
				onChange: (e) => setField("newLga", e.target.value),
				placeholder: "Enter New LGA",
				className: inputCls
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "text",
				required: true,
				value: fields["newTown"] || "",
				onChange: (e) => setField("newTown", e.target.value),
				placeholder: "Enter New Town",
				className: inputCls
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "text",
				required: true,
				value: fields["newCity"] || "",
				onChange: (e) => setField("newCity", e.target.value),
				placeholder: "Enter New City",
				className: inputCls
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("input", {
				type: "text",
				required: true,
				value: fields["newPostalCode"] || "",
				onChange: (e) => setField("newPostalCode", e.target.value),
				placeholder: "Enter New Postal Code",
				className: inputCls
			})
		]
	});
	const renderGenderFields = () => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-3",
		children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
			className: "text-xs font-semibold text-red-600 leading-5",
			children: "*You are required to submit the details below for Change of Gender on Your National ID Card"
		}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
			required: true,
			value: fields["newGender"] || "",
			onChange: (e) => setField("newGender", e.target.value),
			className: inputCls,
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsx("option", {
					value: "",
					children: "Select New Gender"
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("option", {
					value: "Male",
					children: "Male"
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("option", {
					value: "Female",
					children: "Female"
				})
			]
		})]
	});
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "space-y-6 max-w-4xl",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: onBack,
					className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), " Back to Dashboard"]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
					className: "text-xs text-slate-500",
					children: [
						"Home ",
						/* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "mx-1",
							children: "»"
						}),
						" ",
						/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
							className: "text-slate-700",
							children: "NIN Modification"
						})
					]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("div", {
				role: "tablist",
				"aria-label": "NIN modification categories",
				className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 rounded-2xl bg-slate-100/80 border border-slate-200 p-2",
				children: [
					{
						id: "standard",
						label: "NIN Modification",
						sub: "Name, DOB, Phone, Address"
					},
					{
						id: "dob_gap",
						label: "DOB Mod (5+ yrs)",
						sub: "6 to 35 Years Gap"
					},
					{
						id: "delink_mod",
						label: "Mod w/ Delink Issue",
						sub: (() => {
							const min = getMinPositivePrice(NIN_MOD_DELINK_OPTIONS.map((o) => o.key));
							if (min !== null) return `From ${formatNinModPrice(min)}`;
							return catalogStatus === "error" ? "Price unavailable" : "Loading…";
						})()
					},
					{
						id: "self_unlinking",
						label: "Self-Service Unlink",
						sub: (() => {
							const min = getMinPositivePrice(NIN_MOD_UNLINK_OPTIONS.map((o) => o.key));
							if (min !== null) return `From ${formatNinModPrice(min)}`;
							return catalogStatus === "error" ? "Price unavailable" : "Loading…";
						})()
					},
					{
						id: "attestation",
						label: "Attestation Form",
						sub: formatSavedPrice("attestation_form")
					}
				].map((item) => {
					const active = mode === item.id;
					return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						role: "tab",
						"aria-selected": active,
						onClick: () => switchMode(item.id),
						className: `group cursor-pointer rounded-xl border px-3 py-2.5 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C2F] focus-visible:ring-offset-1 ${active ? "border-[#083D1F] bg-[#0D5C2F] text-white shadow-md ring-2 ring-[#0D5C2F]/25" : "border-slate-300 bg-white text-slate-800 shadow-sm hover:-translate-y-0.5 hover:border-[#0D5C2F] hover:bg-[#EEF6F1] hover:shadow-md active:translate-y-0"}`,
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
							className: "flex items-center justify-between gap-1.5 text-xs font-bold leading-tight",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: item.label }), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
								"aria-hidden": "true",
								className: `inline-block h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${active ? "bg-emerald-300" : "bg-slate-300 group-hover:bg-[#0D5C2F]"}`
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: `block text-[10px] mt-1 leading-tight font-medium ${active ? "text-emerald-100" : "text-slate-500 group-hover:text-[#083D1F]"}`,
							children: item.sub
						})]
					}, item.id);
				})
			}),
			catalogStatus === "error" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				role: "alert",
				className: "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-start gap-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-amber-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: [
						"Live prices could not be loaded right now",
						catalogError ? ` (${catalogError})` : "",
						". Submitting is paused until live pricing is confirmed."
					] })]
				}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: () => {
						catalogRetryRef.current = false;
						setCatalogStatus("loading");
						loadCatalog(true);
					},
					className: "rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100",
					children: "Retry Prices"
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
				onSubmit: handleSubmit,
				className: "rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 space-y-5 shadow-sm",
				children: [
					mode === "standard" && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-center text-xs font-semibold text-slate-800 leading-relaxed max-w-2xl mx-auto",
						children: "*You cannot submit the same modification request to another platform while we process it. Violating this policy will result in no refund, as we incur costs for the modifications. Make sure you have not tried DOB MOD before."
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "space-y-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
								className: "font-display text-xl sm:text-2xl font-bold text-slate-900",
								children: "NIN Modification"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("select", {
								"aria-label": "Select Modification Type",
								value: standardKey,
								onChange: (e) => {
									setStandardKey(e.target.value);
									setFields({});
									setUploadFile(null);
									setErrorMsg(null);
									setSuccessMsg(null);
									if (fileInputRef.current) fileInputRef.current.value = "";
								},
								className: "w-full rounded-lg border-2 border-sky-400/70 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-[#0D5C2F] focus:outline-none",
								children: NIN_MOD_STANDARD_OPTIONS.map((opt) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", {
									value: opt.key,
									children: [
										opt.label,
										" (",
										formatSavedPrice(opt.key),
										")"
									]
								}, opt.key))
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "text",
								required: true,
								inputMode: "numeric",
								maxLength: 11,
								pattern: "\\d{11}",
								value: nin,
								onChange: (e) => handleNinInputChange(e.target.value),
								placeholder: "Enter NIN Number",
								className: inputCls
							}),
							renderNinPrecheckButton(),
							renderNinPrecheckDetails(),
							standardKey === "dob" && renderDobFields(),
							standardKey === "name" && renderNameFields(),
							standardKey === "phone" && renderPhoneFields(),
							standardKey === "address" && renderAddressFields(),
							standardKey === "name_dob" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-5",
								children: [renderDobFields(), renderNameFields()]
							}),
							standardKey === "dob_phone" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-5",
								children: [renderDobFields(), renderPhoneFields()]
							}),
							standardKey === "dob_address" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-5",
								children: [renderDobFields(), renderAddressFields()]
							}),
							standardKey === "name_phone" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-5",
								children: [renderNameFields(), renderPhoneFields()]
							}),
							standardKey === "name_address" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-5",
								children: [renderNameFields(), renderAddressFields()]
							}),
							standardKey === "address_phone" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-5",
								children: [renderPhoneFields(), renderAddressFields()]
							}),
							standardKey === "gender" && renderGenderFields(),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "pt-2 space-y-2.5",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
									className: "flex items-start gap-3 cursor-pointer select-none",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										role: "switch",
										"aria-checked": agreeSelfService,
										onClick: () => setAgreeSelfService((v) => !v),
										className: `relative mt-0.5 inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors ${agreeSelfService ? "bg-[#0D5C2F] border-[#0D5C2F]" : "bg-slate-200 border-slate-300"}`,
										children: /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: `inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${agreeSelfService ? "translate-x-5" : "translate-x-0.5"} mt-[1px]` })
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-sm font-medium text-slate-800 leading-snug",
										children: "I agree that this submission does not have already existing account on self service."
									})]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
									className: "text-xs sm:text-sm font-medium text-red-600 leading-relaxed flex items-start gap-1.5",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-red-600" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "WARNING:" }), " ₦500 will be debited from your account if this submission already exists on modification server. Dear user, kindly use the Unlinking Option on your dashboard to delink the Existing Account, after delinking, kindly send a message to the admin before submission."] })]
								})]
							})
						]
					})] }),
					mode === "dob_gap" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "space-y-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
								className: "font-display text-xl sm:text-2xl font-bold text-slate-900",
								children: "NIN DOB Modification"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("select", {
								"aria-label": "Select DOB Gap Range",
								value: dobGapKey,
								onChange: (e) => {
									setDobGapKey(e.target.value);
									setErrorMsg(null);
									setSuccessMsg(null);
								},
								className: "w-full rounded-lg border-2 border-sky-400/70 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-[#0D5C2F] focus:outline-none",
								children: NIN_MOD_DOB_GAP_OPTIONS.map((opt) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", {
									value: opt.key,
									children: [
										opt.label,
										" (",
										formatSavedPrice(opt.key),
										")"
									]
								}, opt.key))
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "text",
								required: true,
								inputMode: "numeric",
								maxLength: 11,
								pattern: "\\d{11}",
								value: nin,
								onChange: (e) => handleNinInputChange(e.target.value),
								placeholder: "Enter NIN Number",
								className: inputCls
							}),
							renderNinPrecheckButton(),
							renderNinPrecheckDetails(),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs font-semibold text-red-600 leading-5",
								children: "*You are required to submit the details below for Change of Date Of Birth on Your National ID Card"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-3",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "text",
										required: true,
										value: fields["fullName"] || "",
										onChange: (e) => setField("fullName", e.target.value),
										placeholder: "Enter FullName",
										className: inputCls
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-[11px] font-semibold text-slate-600 mb-1",
											children: "Enter Wrong DOB"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "date",
											required: true,
											value: fields["wrongDob"] || "",
											onChange: (e) => setField("wrongDob", e.target.value),
											className: inputCls
										})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-[11px] font-semibold text-slate-600 mb-1",
											children: "Enter Correct DOB"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "date",
											required: true,
											value: fields["correctDob"] || "",
											onChange: (e) => setField("correctDob", e.target.value),
											className: inputCls
										})] })]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "text",
										required: true,
										value: fields["lga"] || "",
										onChange: (e) => setField("lga", e.target.value),
										placeholder: "Enter LGA",
										className: inputCls
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "text",
										required: true,
										value: fields["placeOfBirth"] || "",
										onChange: (e) => setField("placeOfBirth", e.target.value),
										placeholder: "Enter Place of Birth/Village",
										className: inputCls
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "text",
										required: true,
										value: fields["motherFullName"] || "",
										onChange: (e) => setField("motherFullName", e.target.value),
										placeholder: "Enter Customer Mother FullName",
										className: inputCls
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										type: "text",
										required: true,
										value: fields["fatherFullName"] || "",
										onChange: (e) => setField("fatherFullName", e.target.value),
										placeholder: "Enter Customer Father FullName",
										className: inputCls
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-1.5 pt-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700",
											children: "Supporting Document (Optional — PDF, JPG, PNG, or image)"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												ref: fileInputRef,
												type: "file",
												accept: ".pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.heic,.heif,application/pdf,image/*",
												onChange: (e) => void handleFileChange(e, "Supporting Document"),
												className: "text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0A4B26] max-w-full"
											}), uploadFile && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
												className: "inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx(FileText, { className: "w-3.5 h-3.5" }),
													uploadFile.fileName,
													" (",
													formatFileSize(uploadFile.sizeBytes),
													")",
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => {
															setUploadFile(null);
															if (fileInputRef.current) fileInputRef.current.value = "";
														},
														"aria-label": "Remove file",
														className: "text-slate-500 hover:text-red-600 ml-1",
														children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-3.5 h-3.5" })
													})
												]
											})]
										})]
									})
								]
							})
						]
					}),
					mode === "attestation" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "space-y-6",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("h2", {
								className: "font-display text-xl sm:text-2xl font-bold text-slate-900 text-center",
								children: ["Attestation Form ", formatSavedPrice("attestation_form")]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-3",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
									className: "font-display text-sm font-bold text-[#083D1F] border-b border-slate-200 pb-1.5",
									children: "Applicant Details"
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("label", {
												className: "block text-xs font-semibold text-slate-700 mb-1",
												children: "NIN"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "text",
												required: true,
												inputMode: "numeric",
												maxLength: 11,
												pattern: "\\d{11}",
												value: nin,
												onChange: (e) => handleNinInputChange(e.target.value),
												className: inputCls
											}),
											renderNinPrecheckButton()
										] }),
										(showNinCheckPrompt || ninCheckState.kind !== "idle") && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "sm:col-span-2 lg:col-span-3 space-y-2",
											children: renderNinPrecheckDetails()
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Firstname"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["firstName"] || "",
											onChange: (e) => setField("firstName", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Middlename"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											value: fields["middleName"] || "",
											onChange: (e) => setField("middleName", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Surname"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["surname"] || "",
											onChange: (e) => setField("surname", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("label", {
												className: "block text-xs font-semibold text-slate-700 mb-1",
												children: "New DOB (Month in words)"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: "date",
												required: true,
												value: fields["newDob"] || "",
												onChange: (e) => setField("newDob", e.target.value),
												className: inputCls
											}),
											fields["newDob"] && /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "text-[11px] text-[#0D5C2F] font-medium mt-0.5",
												children: formatDobWithMonthInWords(fields["newDob"])
											})
										] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "State of Origin"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["stateOfOrigin"] || "",
											onChange: (e) => setField("stateOfOrigin", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "LGA of Origin"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["lgaOfOrigin"] || "",
											onChange: (e) => setField("lgaOfOrigin", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Town of Origin"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["townOfOrigin"] || "",
											onChange: (e) => setField("townOfOrigin", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "State of Birth"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["stateOfBirth"] || "",
											onChange: (e) => setField("stateOfBirth", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "LGA of Birth"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["lgaOfBirth"] || "",
											onChange: (e) => setField("lgaOfBirth", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Place of Birth"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["placeOfBirth"] || "",
											onChange: (e) => setField("placeOfBirth", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "State of Residence"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["stateOfResidence"] || "",
											onChange: (e) => setField("stateOfResidence", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "LGA of Residence"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["lgaOfResidence"] || "",
											onChange: (e) => setField("lgaOfResidence", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Town of Residence"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["townOfResidence"] || "",
											onChange: (e) => setField("townOfResidence", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Residence Address"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["residenceAddress"] || "",
											onChange: (e) => setField("residenceAddress", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Work Address"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											value: fields["workAddress"] || "",
											onChange: (e) => setField("workAddress", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Marital Status"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
											required: true,
											value: fields["maritalStatus"] || "",
											onChange: (e) => setField("maritalStatus", e.target.value),
											className: inputCls,
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("option", {
													value: "",
													children: "Choose..."
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("option", {
													value: "Single",
													children: "Single"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("option", {
													value: "Married",
													children: "Married"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("option", {
													value: "Divorced",
													children: "Divorced"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("option", {
													value: "Widowed",
													children: "Widowed"
												})
											]
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Highest Level of Education"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["educationLevel"] || "",
											onChange: (e) => setField("educationLevel", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Occupation"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["occupation"] || "",
											onChange: (e) => setField("occupation", e.target.value),
											className: inputCls
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1",
											children: "Religion"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "text",
											required: true,
											value: fields["religion"] || "",
											onChange: (e) => setField("religion", e.target.value),
											className: inputCls
										})] })
									]
								})]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-4",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
										className: "font-display text-sm font-bold text-[#083D1F] border-b border-slate-200 pb-1.5",
										children: "Parent Details"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-2.5",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "text-xs font-bold text-slate-700",
											children: "Father Information"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Surname"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["fatherSurname"] || "",
													onChange: (e) => setField("fatherSurname", e.target.value),
													className: inputCls
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "First Name"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["fatherFirstName"] || "",
													onChange: (e) => setField("fatherFirstName", e.target.value),
													className: inputCls
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "State of Origin"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["fatherStateOfOrigin"] || "",
													onChange: (e) => setField("fatherStateOfOrigin", e.target.value),
													className: inputCls
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "LGA of Origin"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["fatherLgaOfOrigin"] || "",
													onChange: (e) => setField("fatherLgaOfOrigin", e.target.value),
													className: inputCls
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Town of Origin"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["fatherTownOfOrigin"] || "",
													onChange: (e) => setField("fatherTownOfOrigin", e.target.value),
													className: inputCls
												})] })
											]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-2.5 pt-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "text-xs font-bold text-slate-700",
											children: "Mother Information"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Surname"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["motherSurname"] || "",
													onChange: (e) => setField("motherSurname", e.target.value),
													className: inputCls
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "First Name"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["motherFirstName"] || "",
													onChange: (e) => setField("motherFirstName", e.target.value),
													className: inputCls
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Maiden Name"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["motherMaidenName"] || "",
													onChange: (e) => setField("motherMaidenName", e.target.value),
													className: inputCls
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "State of Origin"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["motherStateOfOrigin"] || "",
													onChange: (e) => setField("motherStateOfOrigin", e.target.value),
													className: inputCls
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "LGA of Origin"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["motherLgaOfOrigin"] || "",
													onChange: (e) => setField("motherLgaOfOrigin", e.target.value),
													className: inputCls
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Town of Origin"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: fields["motherTownOfOrigin"] || "",
													onChange: (e) => setField("motherTownOfOrigin", e.target.value),
													className: inputCls
												})] })
											]
										})]
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3 text-xs text-slate-700",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("p", {
										className: "font-medium leading-relaxed",
										children: "Please note that an Age Declaration or Court Affidavit of Age is required to process your Birth Attestation."
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("ul", {
										className: "list-disc pl-5 space-y-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("li", { children: "If you already have the document, kindly upload and proceed." }), /* @__PURE__ */ import_jsx_runtime.jsxs("li", { children: [
											"If you do not have it, we can assist you in securing one at a fee of ",
											formatNinModPrice(affidavitFeeKobo),
											"."
										] })]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
										className: "flex items-start gap-2.5 cursor-pointer pt-1",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "checkbox",
											checked: requestAffidavitAssistance,
											onChange: (e) => setRequestAffidavitAssistance(e.target.checked),
											className: "mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0D5C2F]"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "font-medium text-slate-800",
											children: "If you do not have Declaration of Age document, kindly request by ticking the button"
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "space-y-1.5 pt-1",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "block text-xs font-semibold text-slate-800",
												children: ["Upload Affidavit ", !requestAffidavitAssistance && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "text-red-600",
													children: "*"
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
													ref: fileInputRef,
													type: "file",
													accept: ".pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.heic,.heif,application/pdf,image/*",
													onChange: (e) => void handleFileChange(e, "Age Declaration / Court Affidavit"),
													className: "text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0A4B26] max-w-full"
												}), uploadFile && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
													className: "inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx(Upload, { className: "w-3.5 h-3.5" }),
														uploadFile.fileName,
														" (",
														formatFileSize(uploadFile.sizeBytes),
														")",
														/* @__PURE__ */ import_jsx_runtime.jsx("button", {
															type: "button",
															onClick: () => {
																setUploadFile(null);
																if (fileInputRef.current) fileInputRef.current.value = "";
															},
															"aria-label": "Remove file",
															className: "text-slate-500 hover:text-red-600 ml-1",
															children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-3.5 h-3.5" })
														})
													]
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "text-[11px] text-slate-500",
												children: "PDF, JPG, JPEG, PNG, WebP, GIF, BMP, TIFF, or HEIC (max 5 MB)."
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "text-sm font-bold text-slate-900 pt-1",
										children: [
											"Total Price:",
											" ",
											/* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-mono text-[#0D5C2F]",
												children: catalogLoaded && totalChargeKobo > 0 ? formatNinModPrice(totalChargeKobo) : catalogStatus === "error" ? "Unavailable" : "Loading saved price…"
											})
										]
									})
								]
							})
						]
					}),
					mode === "delink_mod" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "space-y-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
								className: "font-display text-xl sm:text-2xl font-bold text-slate-900",
								children: "NIN Modification With Delink Issue"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("select", {
								"aria-label": "Select Modification Type",
								value: delinkKey,
								onChange: (e) => {
									setDelinkKey(e.target.value);
									setFields({});
									setUploadFile(null);
									setErrorMsg(null);
									setSuccessMsg(null);
									if (fileInputRef.current) fileInputRef.current.value = "";
								},
								className: "w-full rounded-lg border-2 border-sky-400/70 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-[#0D5C2F] focus:outline-none",
								children: NIN_MOD_DELINK_OPTIONS.map((opt) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", {
									value: opt.key,
									children: [
										opt.label.replace(" (Delink Issue)", ""),
										" (",
										formatSavedPrice(opt.key),
										")"
									]
								}, opt.key))
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "text",
								required: true,
								inputMode: "numeric",
								maxLength: 11,
								pattern: "\\d{11}",
								value: nin,
								onChange: (e) => handleNinInputChange(e.target.value),
								placeholder: "Enter NIN Number",
								className: inputCls
							}),
							renderNinPrecheckButton(),
							renderNinPrecheckDetails(),
							delinkKey === "delink_dob" && renderDobFields(),
							delinkKey === "delink_name" && renderNameFields(),
							delinkKey === "delink_phone" && renderPhoneFields(),
							delinkKey === "delink_address" && renderAddressFields()
						]
					}),
					mode === "self_unlinking" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "space-y-4",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
								className: "text-center text-sm font-bold text-slate-900 leading-relaxed max-w-md mx-auto",
								children: [
									"Submit your NIN Number and Email for ",
									unlinkKey === "recover_email" ? "Email Recovery" : "Delink",
									". costs",
									" ",
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "text-[#0D5C2F] font-mono",
										children: formatSavedPrice(unlinkKey)
									})
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
								className: "font-display text-xl sm:text-2xl font-bold text-slate-900",
								children: "Self Services Device Unlinking"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("select", {
								"aria-label": "Select Email Type",
								value: unlinkKey,
								onChange: (e) => {
									setUnlinkKey(e.target.value);
									setErrorMsg(null);
									setSuccessMsg(null);
								},
								className: "w-full rounded-lg border-2 border-sky-400/70 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 focus:border-[#0D5C2F] focus:outline-none",
								children: NIN_MOD_UNLINK_OPTIONS.map((opt) => /* @__PURE__ */ import_jsx_runtime.jsxs("option", {
									value: opt.key,
									children: [
										opt.label,
										" (",
										formatSavedPrice(opt.key),
										")"
									]
								}, opt.key))
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "text",
								required: true,
								inputMode: "numeric",
								maxLength: 11,
								pattern: "\\d{11}",
								value: nin,
								onChange: (e) => handleNinInputChange(e.target.value),
								placeholder: "Enter NIN",
								className: inputCls
							}),
							renderNinPrecheckButton(),
							renderNinPrecheckDetails(),
							/* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "email",
								required: true,
								value: fields["email"] || "",
								onChange: (e) => setField("email", e.target.value),
								placeholder: "Enter Email Address",
								className: inputCls
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-1.5 pt-1",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
									className: "block text-xs font-semibold text-slate-700",
									children: "Supporting Screenshot / Document (Optional — PDF, JPG, PNG, or image)"
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
										ref: fileInputRef,
										type: "file",
										accept: ".pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.heic,.heif,application/pdf,image/*",
										onChange: (e) => void handleFileChange(e, "Supporting Document"),
										className: "text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#0D5C2F] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0A4B26] max-w-full"
									}), uploadFile && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
										className: "inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx(FileText, { className: "w-3.5 h-3.5" }),
											uploadFile.fileName,
											" (",
											formatFileSize(uploadFile.sizeBytes),
											")",
											/* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => {
													setUploadFile(null);
													if (fileInputRef.current) fileInputRef.current.value = "";
												},
												"aria-label": "Remove file",
												className: "text-slate-500 hover:text-red-600 ml-1",
												children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-3.5 h-3.5" })
											})
										]
									})]
								})]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-xl border border-[#C6E0D0] bg-[#EEF6F1] p-4 space-y-3",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2 text-xs",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
								className: "font-semibold text-[#083D1F]",
								children: [
									"Total Charge:",
									" ",
									/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
										className: "font-mono text-base text-[#0D5C2F] ml-1",
										children: catalogLoaded && totalChargeKobo > 0 ? formatNaira(totalChargeKobo) : catalogStatus === "error" ? "Unavailable" : "Loading saved price…"
									})
								]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
								className: "text-slate-600",
								children: [
									"Wallet Balance: ",
									/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
										className: "font-mono text-[#083D1F]",
										children: formatNaira(walletBalanceKobo)
									}),
									walletBalanceKobo < totalChargeKobo && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: onGoToWallet,
										className: "ml-2 font-semibold text-[#0D5C2F] underline",
										children: "Fund Wallet"
									})
								]
							})]
						}), hasTransactionPin ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "max-w-xs",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
								className: "block text-xs font-semibold text-slate-700 mb-1",
								children: "4-digit Transaction PIN"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
								type: "password",
								required: true,
								inputMode: "numeric",
								maxLength: 4,
								pattern: "\\d{4}",
								value: transactionPin,
								onChange: (e) => setTransactionPin(e.target.value.replace(/\D/g, "").slice(0, 4)),
								placeholder: "••••",
								className: "w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm tracking-[0.4em] text-center focus:border-[#0D5C2F] focus:outline-none"
							})]
						}) : /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "You need a 4-digit Transaction PIN before submitting modification work." }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: onGoToAccountPin,
								className: "font-bold underline",
								children: "Set PIN Now"
							})]
						})]
					}),
					errorMsg && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 flex items-start gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-red-600" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: errorMsg })]
					}),
					successMsg && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 flex items-start gap-2",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-4 h-4 shrink-0 mt-0.5 text-emerald-600" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: successMsg })]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: mode === "attestation" ? "flex justify-center" : "flex justify-start",
						children: /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "submit",
							disabled: submitting || !catalogLoaded || totalChargeKobo <= 0,
							className: "inline-flex items-center justify-center gap-2 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] px-6 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-60 min-w-[140px]",
							children: submitting ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-4 h-4 animate-spin" }), "Submitting…"] }) : /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [mode !== "attestation" && /* @__PURE__ */ import_jsx_runtime.jsx(Fingerprint, { className: "w-4 h-4" }), catalogLoaded && totalChargeKobo > 0 ? "Submit" : catalogStatus === "error" ? "Prices unavailable" : "Loading price…"] })
						})
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-xl bg-white border border-slate-200 overflow-hidden shadow-sm",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
						className: "font-display text-sm font-bold text-slate-900",
						children: "All Recent Service Perform"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => void loadHistory(),
						className: "text-xs font-semibold text-[#0D5C2F] hover:underline",
						children: "Refresh"
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "overflow-x-auto",
					children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
						className: "w-full text-left border-collapse text-xs",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
							className: "bg-slate-50 border-b border-slate-200 font-bold text-slate-800 whitespace-nowrap",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "#"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "ServiceNo"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "NIN"
								}),
								mode !== "attestation" && /* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "ServiceType"
								}),
								mode !== "attestation" && /* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "TrackingID"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "Amount"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "Date"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "Preview"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "Result"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "Status"
								}),
								mode === "attestation" && /* @__PURE__ */ import_jsx_runtime.jsx("th", {
									className: "py-2.5 px-3",
									children: "Action"
								})
							]
						}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
							className: "divide-y divide-slate-100",
							children: loadingHistory ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
								colSpan: 10,
								className: "py-8 text-center text-slate-500",
								children: "Loading records…"
							}) }) : records.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
								colSpan: 10,
								className: "py-6 px-4 text-slate-600 font-medium",
								children: "NO Record"
							}) }) : records.map((rec, idx) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
								className: "hover:bg-slate-50 whitespace-nowrap",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3 text-slate-500",
										children: idx + 1
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3 font-mono font-semibold text-slate-800",
										children: rec.reference
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3 font-mono text-slate-600",
										children: rec.maskedNin
									}),
									mode !== "attestation" && /* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3 text-slate-800",
										children: rec.serviceType
									}),
									mode !== "attestation" && /* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3 font-mono text-slate-700",
										children: rec.trackingId || "—"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3 font-mono font-semibold text-[#083D1F]",
										children: formatNaira(rec.amountChargedKobo)
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3 text-slate-500",
										children: formatDateTime(rec.createdAt)
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3",
										children: /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => void openPreview(rec.reference),
											className: "inline-flex items-center gap-1 text-[#0D5C2F] font-semibold hover:underline",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Eye, { className: "w-3.5 h-3.5" }), "View"]
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3",
										children: rec.hasResultFile ? /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: () => void handleDownloadFile(`/api/customer/nin-modification/records/${encodeURIComponent(rec.reference)}/result-file`, rec.resultFileName || `${rec.reference}-result.pdf`),
											className: "inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), "Download"]
										}) : rec.resultNote ? /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "max-w-[160px] truncate inline-block text-slate-700",
											title: rec.resultNote,
											children: rec.resultNote
										}) : /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-slate-400",
											children: "Pending"
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3",
										children: /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: rec.outcomeLabel || (rec.status === "succeeded" ? "Successful" : rec.status) })
									}),
									mode === "attestation" && /* @__PURE__ */ import_jsx_runtime.jsx("td", {
										className: "py-2.5 px-3",
										children: /* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => void openPreview(rec.reference),
											className: "rounded border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100",
											children: "Details"
										})
									})
								]
							}, rec.reference))
						})]
					})
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "rounded-xl bg-[#27272A] px-5 py-4 text-center text-white text-xs space-y-1",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "font-medium",
					children: "For any inquiry Message Admin on WhatsApp"
				}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
					className: "text-slate-300",
					children: "Copyright © 2026 SmartVarfy. All rights reserved."
				})]
			}),
			(loadingPreview || previewRecord) && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
				className: "fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4",
				children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "bg-[#083D1F] px-5 py-4 text-white flex items-center justify-between shrink-0",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "font-display text-base font-bold",
							children: previewRecord?.serviceType || "Loading submission…"
						}), previewRecord && /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-xs font-mono text-white/80",
							children: previewRecord.reference
						})] }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => setPreviewRecord(null),
							"aria-label": "Close preview",
							className: "p-1 text-white/80 hover:text-white",
							children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-5 h-5" })
						})]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "p-5 overflow-y-auto space-y-4 text-xs",
						children: loadingPreview && !previewRecord ? /* @__PURE__ */ import_jsx_runtime.jsx("div", {
							className: "py-10 text-center text-slate-500",
							children: "Loading details…"
						}) : previewRecord ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "grid grid-cols-2 gap-3 rounded-lg bg-[#EEF6F1] border border-[#C6E0D0] p-3",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[11px] text-slate-500",
										children: "Status"
									}), /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: previewRecord.outcomeLabel || (previewRecord.status === "succeeded" ? "Successful" : previewRecord.status) })] }),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[11px] text-slate-500",
										children: "Amount"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("strong", {
										className: "font-mono text-[#083D1F]",
										children: formatNaira(previewRecord.amountChargedKobo)
									})] }),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[11px] text-slate-500",
										children: "NIN"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-mono text-slate-800",
										children: previewRecord.maskedNin
									})] }),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "block text-[11px] text-slate-500",
										children: "Tracking ID"
									}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-mono text-slate-800",
										children: previewRecord.trackingId || "Not assigned yet"
									})] })
								]
							}),
							previewRecord.resultNote && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "font-bold text-[11px] uppercase tracking-wide",
									children: "Admin Result Note"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "mt-1",
									children: previewRecord.resultNote
								})]
							}),
							previewRecord.hasResultFile && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: () => void handleDownloadFile(`/api/customer/nin-modification/records/${encodeURIComponent(previewRecord.reference)}/result-file`, previewRecord.resultFileName || `${previewRecord.reference}-result.pdf`),
								className: "w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0D5C2F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0A4B26]",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-4 h-4" }),
									"Download Result Document (",
									previewRecord.resultFileName || "file",
									")"
								]
							}),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-1.5",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "font-bold text-slate-800",
									children: "Submitted Details"
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "divide-y divide-slate-100 rounded-lg border border-slate-200",
									children: [Object.entries(previewRecord.fields).map(([k, v]) => v ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "px-3 py-2 flex justify-between gap-4",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-slate-500",
											children: prettyFieldLabel(k)
										}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "font-medium text-slate-900 text-right",
											children: v
										})]
									}, k) : null), previewRecord.requestAffidavitAssistance && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "px-3 py-2 flex justify-between gap-4 bg-amber-50/70",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
											className: "text-amber-800",
											children: "Declaration of Age Assistance"
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
											className: "font-semibold text-amber-900",
											children: [
												"Requested (+",
												formatNinModPrice(affidavitFeeKobo),
												")"
											]
										})]
									})]
								})]
							}),
							previewRecord.attachments.length > 0 && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-2",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "font-bold text-slate-800",
									children: "Your Uploaded Documents"
								}), previewRecord.attachments.map((att) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: () => void handleDownloadFile(`/api/customer/nin-modification/records/${encodeURIComponent(previewRecord.reference)}/files/${att.index}`, att.fileName),
									className: "w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "min-w-0",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "font-semibold text-slate-800 truncate",
											children: att.fileName
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "text-[11px] text-slate-500",
											children: [
												att.fieldLabel,
												" · ",
												formatFileSize(att.sizeBytes)
											]
										})]
									}), /* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-4 h-4 text-[#0D5C2F] shrink-0" })]
								}, att.index))]
							})
						] }) : null
					})]
				})
			})
		]
	});
};
// src/components/PdfSlipCanvasViewer.tsx
var PdfSlipCanvasViewer = ({ pdfBytes, blobUrl, title }) => {
	const containerRef = import_react.useRef(null);
	const [rendering, setRendering] = import_react.useState(true);
	const [pageCount, setPageCount] = import_react.useState(0);
	const [fallbackToIframe, setFallbackToIframe] = import_react.useState(false);
	import_react.useEffect(() => {
		let cancelled = false;
		let loadingTask = null;
		const container = containerRef.current;
		const renderPdf = async () => {
			if (!container) return;
			setRendering(true);
			setFallbackToIframe(false);
			setPageCount(0);
			container.replaceChildren();
			try {
				const [pdfjsLib, workerMod] = await Promise.all([__vitePreload(() => import("./pdf-vendor-BW9cHmUu.js").then((n) => n.n), __vite__mapDeps([0,1])), __vitePreload(() => import("./pdf-vendor-BW9cHmUu.js").then((n) => n.t), __vite__mapDeps([0,1]))]);
				if (cancelled) return;
				pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
				const dataCopy = pdfBytes.slice();
				loadingTask = pdfjsLib.getDocument({ data: dataCopy });
				const pdfDoc = await loadingTask.promise;
				if (cancelled) return;
				setPageCount(pdfDoc.numPages);
				const containerWidth = Math.max(280, Math.min(container.clientWidth || 680, 900));
				const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
				for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
					if (cancelled) return;
					const page = await pdfDoc.getPage(pageNum);
					const unscaledViewport = page.getViewport({ scale: 1 });
					const cssScale = (containerWidth - 16) / unscaledViewport.width;
					const renderViewport = page.getViewport({ scale: cssScale * dpr });
					const canvas = document.createElement("canvas");
					canvas.width = Math.floor(renderViewport.width);
					canvas.height = Math.floor(renderViewport.height);
					canvas.style.width = `${Math.floor(unscaledViewport.width * cssScale)}px`;
					canvas.style.height = `${Math.floor(unscaledViewport.height * cssScale)}px`;
					canvas.className = "block mx-auto bg-white shadow-sm rounded border border-slate-200 max-w-full h-auto";
					canvas.setAttribute("aria-label", `${title} — Page ${pageNum}`);
					container.appendChild(canvas);
					await page.render({
						canvas,
						viewport: renderViewport
					}).promise;
				}
			} catch {
				if (!cancelled) setFallbackToIframe(true);
			} finally {
				if (!cancelled) setRendering(false);
			}
		};
		renderPdf();
		return () => {
			cancelled = true;
			if (loadingTask) loadingTask.destroy().catch(() => void 0);
		};
	}, [pdfBytes, title]);
	if (fallbackToIframe) return /* @__PURE__ */ import_jsx_runtime.jsx("iframe", {
		src: blobUrl,
		title,
		className: "w-full h-[460px] sm:h-[580px] bg-white"
	});
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "relative bg-slate-100 p-2 sm:p-3 min-h-[260px] max-h-[640px] overflow-y-auto",
		children: [
			rendering && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex flex-col items-center justify-center gap-2 py-12 text-xs text-slate-600",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-5 h-5 animate-spin text-[#0D5C2F]" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Rendering slip preview…" })]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsx("div", {
				ref: containerRef,
				className: "space-y-3"
			}),
			!rendering && pageCount > 1 && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
				className: "mt-2 text-center text-[11px] text-slate-500",
				children: [
					"Showing ",
					pageCount,
					" pages"
				]
			})
		]
	});
};
// src/components/ReceiptModal.tsx
var FIELD_LABELS = {
	verificationMode: "Mode",
	maskedId: "Masked Identifier",
	fullName: "Full Name",
	full_name: "Full Name",
	firstName: "First Name",
	firstname: "First Name",
	first_name: "First Name",
	lastName: "Last Name",
	last_name: "Last Name",
	surname: "Surname",
	middleName: "Middle Name",
	middlename: "Middle Name",
	middle_name: "Middle Name",
	dateOfBirth: "Date of Birth",
	date_of_birth: "Date of Birth",
	birthdate: "Date of Birth",
	birthstate: "Birth State",
	birthlga: "Birth LGA",
	gender: "Gender",
	phone: "Phone",
	telephoneno: "Phone",
	phoneMasked: "Masked Phone",
	address: "Address",
	residence_AdressLine1: "Address",
	residence_Town: "Town",
	state: "State",
	residence_state: "Residence State",
	self_origin_state: "State of Origin",
	lga: "LGA",
	residence_lga: "Residence LGA",
	self_origin_lga: "LGA of Origin",
	trackingId: "Tracking ID",
	tracking_id: "Tracking ID",
	transaction_id: "Provider Transaction ID",
	responseCode: "Response Code",
	enrollmentBank: "Enrollment Bank",
	enrollment_bank: "Enrollment Bank",
	companyName: "Company Name",
	company_name: "Company Name",
	rcNumber: "RC / BN Number",
	rc_number: "RC / BN Number",
	fullNameMatch: "Name Match",
	dobMatch: "Date of Birth Match",
	verificationStatus: "Provider Result Status",
	requestStatus: "Request Status",
	slipType: "Slip Format",
	verificationMethod: "Verification Method",
	validationType: "Validation Type",
	policyNote: "Refund Policy",
	trackingNote: "Status Note",
	referenceNote: "Notice",
	message: "Server Message"
};
var ReceiptModal = ({ receipt, onClose }) => {
	const [downloading, setDownloading] = import_react.useState(false);
	const [downloadingSummary, setDownloadingSummary] = import_react.useState(false);
	const [downloadMsg, setDownloadMsg] = import_react.useState(null);
	const [previewLoading, setPreviewLoading] = import_react.useState(false);
	const [previewBlobUrl, setPreviewBlobUrl] = import_react.useState(null);
	const [previewPdfBytes, setPreviewPdfBytes] = import_react.useState(null);
	const [previewSource, setPreviewSource] = import_react.useState(null);
	const [previewError, setPreviewError] = import_react.useState(null);
	const [previewDiagnostic, setPreviewDiagnostic] = import_react.useState(null);
	const [previewFilename, setPreviewFilename] = import_react.useState(`SmartVarfy-${receipt.reference}-slip.pdf`);
	const canDownloadSlip = receipt.status === "succeeded" && !receipt.slipExpired;
	const isLive = receipt.environment !== "mock";
	const loadOfficialSlipPreview = import_react.useCallback(async () => {
		if (!canDownloadSlip) return;
		setPreviewLoading(true);
		setPreviewError(null);
		setPreviewDiagnostic(null);
		setPreviewSource(null);
		try {
			const headers = new Headers();
			headers.set("X-Requested-With", "SmartVarfy");
			const token = getAuthToken();
			if (token) headers.set("Authorization", `Bearer ${token}`);
			const rawUrl = receipt.slipPreviewUrl || `/api/customer/verifications/${encodeURIComponent(receipt.reference)}/slip?inline=1${isLive ? "&source=provider" : ""}`;
			const url = resolveApiUrl(rawUrl);
			const retryDelays = [
				1e3,
				2e3,
				4e3
			];
			let res = null;
			for (let attempt = 0; attempt <= retryDelays.length; attempt++) try {
				const candidate = await fetch(url, {
					method: "GET",
					headers,
					credentials: "include"
				});
				const retryable = candidate.status === 429 || candidate.status === 500 || candidate.status === 502 || candidate.status === 503 || candidate.status === 504;
				if (!candidate.ok && retryable && attempt < retryDelays.length) {
					await new Promise((r) => setTimeout(r, retryDelays[attempt]));
					continue;
				}
				res = candidate;
				break;
			} catch (err) {
				if (attempt < retryDelays.length) {
					await new Promise((r) => setTimeout(r, retryDelays[attempt]));
					continue;
				}
				throw err;
			}
			if (!res) {
				setPreviewError("Unable to load slip preview right now. Please tap Retry Slip.");
				return;
			}
			if (!res.ok) {
				let msg = `Could not load slip preview (${res.status}).`;
				let diagLine = null;
				if ((res.headers.get("content-type") || "").includes("application/json")) {
					const json = await res.json().catch(() => ({}));
					if (json.error) msg = json.error;
					if (json.diagnostic) {
						const d = json.diagnostic;
						const parts = [];
						if (d.correlationId) parts.push(`Ref ${d.correlationId}`);
						if (d.providerBaseHost) parts.push(`Host ${d.providerBaseHost}`);
						if (d.slipMapping) parts.push(`Map ${d.slipMapping}`);
						parts.push(`url:${d.hasStoredUrl ? "yes" : "no"}`);
						parts.push(`tx:${d.hasTxId ? "yes" : "no"}`);
						if (d.decryptionUnavailable) parts.push("decrypt:fail");
						if (d.urlStage) parts.push(`urlResult:${d.urlStage}${d.urlStatus ? `(${d.urlStatus})` : ""}${d.urlMessage ? ` "${d.urlMessage}"` : ""}`);
						if (d.liveStage) parts.push(`liveResult:${d.liveStage}${d.liveStatus ? `(${d.liveStatus})` : ""}${d.liveMessage ? ` "${d.liveMessage}"` : ""}`);
						diagLine = parts.join(" · ");
					}
				}
				setPreviewError(msg);
				setPreviewDiagnostic(diagLine);
				return;
			}
			const ct = (res.headers.get("content-type") || "").toLowerCase();
			if (!ct.includes("application/pdf") && !ct.includes("application/octet-stream")) {
				setPreviewError("Verification server did not return a PDF slip.");
				return;
			}
			const filenameMatch = (res.headers.get("content-disposition") || "").match(/filename="?([^";\n]+)"?/i);
			if (filenameMatch?.[1]) setPreviewFilename(filenameMatch[1].trim());
			const src = res.headers.get("x-slip-source") || null;
			const blob = await res.blob();
			const buffer = await blob.arrayBuffer();
			const bytes = new Uint8Array(buffer);
			const nextUrl = URL.createObjectURL(blob);
			setPreviewSource(src);
			setPreviewPdfBytes(bytes);
			setPreviewBlobUrl((prev) => {
				if (prev) URL.revokeObjectURL(prev);
				return nextUrl;
			});
		} catch (err) {
			setPreviewPdfBytes(null);
			setPreviewError(err instanceof Error ? err.message : "Unable to fetch official slip preview.");
		} finally {
			setPreviewLoading(false);
		}
	}, [
		canDownloadSlip,
		isLive,
		receipt.reference,
		receipt.slipPreviewUrl
	]);
	import_react.useEffect(() => {
		loadOfficialSlipPreview();
	}, [loadOfficialSlipPreview]);
	import_react.useEffect(() => {
		return () => {
			if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
		};
	}, [previewBlobUrl]);
	const handleDownloadOfficialSlip = async () => {
		setDownloadMsg(null);
		if (isLive && previewBlobUrl && isOfficialProviderPdf) {
			const link = document.createElement("a");
			link.href = previewBlobUrl;
			link.download = previewFilename;
			link.rel = "noopener";
			document.body.appendChild(link);
			link.click();
			link.remove();
			setDownloadMsg({
				kind: "success",
				text: `Downloaded official provider/NIMC slip (${previewFilename}).`
			});
			return;
		}
		setDownloading(true);
		try {
			if (isLive) {
				const headers = new Headers({ "X-Requested-With": "SmartVarfy" });
				const token = getAuthToken();
				if (token) headers.set("Authorization", `Bearer ${token}`);
				const url = resolveApiUrl(`/api/customer/verifications/${encodeURIComponent(receipt.reference)}/slip?source=provider`);
				const response = await fetch(url, {
					method: "GET",
					headers,
					credentials: "include"
				});
				if (!response.ok) {
					const body = await response.json().catch(() => ({}));
					throw new Error(body.error || `Official provider slip download failed (${response.status}).`);
				}
				const source = response.headers.get("x-slip-source") || "";
				const contentType = (response.headers.get("content-type") || "").toLowerCase();
				if (!source.startsWith("provider_pdf") || !contentType.includes("application/pdf") && !contentType.includes("application/octet-stream")) throw new Error("The provider did not return an official PDF. No summary PDF was downloaded as an official slip. Please retry or contact support.");
				const blob = await response.blob();
				const filename = (response.headers.get("content-disposition") || "").match(/filename="?([^";\\n]+)"?/i)?.[1]?.trim() || previewFilename;
				const blobUrl = URL.createObjectURL(blob);
				const link = document.createElement("a");
				link.href = blobUrl;
				link.download = filename;
				link.rel = "noopener";
				document.body.appendChild(link);
				link.click();
				link.remove();
				window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4e3);
				setDownloadMsg({
					kind: "success",
					text: `Downloaded official provider/NIMC slip (${filename}).`
				});
			} else {
				const url = receipt.slipDownloadUrl || `/api/customer/verifications/${encodeURIComponent(receipt.reference)}/slip`;
				const result = await downloadAuthenticatedFile(url, previewFilename);
				setDownloadMsg({
					kind: "success",
					text: `Downloaded ${result.filename}.`
				});
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Unable to download official slip PDF right now.";
			if (!previewError || previewError !== msg) setDownloadMsg({
				kind: "error",
				text: msg
			});
			if (!previewError) setPreviewError(msg);
		} finally {
			setDownloading(false);
		}
	};
	const handleDownloadGeneratedSlip = async () => {
		setDownloadMsg(null);
		setDownloadingSummary(true);
		try {
			const result = await downloadAuthenticatedFile(`/api/customer/verifications/${encodeURIComponent(receipt.reference)}/slip?source=generated`, `SmartVarfy-${receipt.reference}-summary-slip.pdf`);
			setDownloadMsg({
				kind: "success",
				text: `Downloaded SmartVarfy verification summary slip (${result.filename}).`
			});
		} catch (err) {
			setDownloadMsg({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to generate summary slip PDF right now."
			});
		} finally {
			setDownloadingSummary(false);
		}
	};
	const handleDownloadReceiptPdf = async () => {
		setDownloadMsg(null);
		setDownloading(true);
		try {
			const result = await downloadAuthenticatedFile(`/api/customer/verifications/${encodeURIComponent(receipt.reference)}/slip?format=receipt`, `SmartVarfy-${receipt.reference}-receipt.pdf`);
			setDownloadMsg({
				kind: "success",
				text: `Downloaded transaction receipt (${result.filename}).`
			});
		} catch (err) {
			setDownloadMsg({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to download receipt PDF right now."
			});
		} finally {
			setDownloading(false);
		}
	};
	const handleDownloadJson = () => {
		const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${receipt.reference}-receipt.json`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 4e3);
	};
	const handlePrint = () => {
		window.print();
	};
	const isOfficialProviderPdf = Boolean(previewSource?.startsWith("provider_pdf"));
	return /* @__PURE__ */ import_jsx_runtime.jsx("div", {
		className: "fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/70 p-2 sm:p-4 overflow-y-auto",
		children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
			className: "print-only-receipt w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-2 sm:my-auto",
			children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "bg-[#0D5C2F] px-4 sm:px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3",
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center gap-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: onClose,
						"aria-label": "Back",
						className: "no-print inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white min-h-[36px]",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), "Back"]
					}), /* @__PURE__ */ import_jsx_runtime.jsx(BrandMark, { tone: "dark" })]
				}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center gap-2 no-print",
					children: [
						/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
							type: "button",
							onClick: handlePrint,
							className: "inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white/15 hover:bg-white/25 text-white whitespace-nowrap shrink-0 min-h-[36px]",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(Printer, { className: "w-3.5 h-3.5" }), "Print"]
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: handleDownloadJson,
							className: "inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white/15 hover:bg-white/25 text-white whitespace-nowrap shrink-0 min-h-[36px]",
							children: "JSON"
						}),
						/* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: onClose,
							"aria-label": "Close receipt",
							className: "p-1.5 rounded-lg text-emerald-100 hover:text-white hover:bg-white/10 min-h-[36px] min-w-[36px] flex items-center justify-center",
							children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-4 h-4" })
						})
					]
				})]
			}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "p-4 sm:p-6 space-y-5",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "no-print flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EEF6F1] border border-[#C6E0D0] p-4",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "text-xs text-[#083D1F]",
							children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
								className: "font-bold flex items-center gap-1.5",
								children: [isOfficialProviderPdf ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-4 h-4 text-[#0D5C2F]" }) : /* @__PURE__ */ import_jsx_runtime.jsx(FileText, { className: "w-4 h-4 text-[#0D5C2F]" }), canDownloadSlip ? isLive ? "Official Verification Server Slip (NIMC / Provider PDF)" : `${receipt.slipType ? `${receipt.slipType.toUpperCase()} Slip` : "Test Slip"} Ready (Mock Mode)` : receipt.slipExpired ? "Slip Retention Expired" : "Transaction Receipt Ready (PDF)"]
							}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-0.5 text-slate-600",
								children: canDownloadSlip ? isLive ? "Preview the exact PDF returned by the verification server below, then download it." : "Preview the mock test slip below, or connect your live Hubbu API key to receive official NIMC PDFs." : receipt.slipExpired ? "This slip passed its 30-day retention window. You can still download the payment receipt." : "Download a PDF copy of this transaction record."
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [canDownloadSlip && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								disabled: downloading || previewLoading,
								onClick: handleDownloadOfficialSlip,
								className: "inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-xs font-semibold text-white whitespace-nowrap min-h-[40px]",
								children: [downloading ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), isLive ? "Download Official Slip (PDF)" : "Download Slip (PDF)"]
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								disabled: downloading,
								onClick: handleDownloadReceiptPdf,
								className: "inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 hover:border-[#0D5C2F] disabled:opacity-60 text-xs font-semibold text-[#083D1F] whitespace-nowrap min-h-[40px]",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), "Receipt PDF"]
							})]
						})]
					}),
					downloadMsg && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: `no-print rounded-lg px-3.5 py-2.5 text-xs flex items-center gap-2 border ${downloadMsg.kind === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-red-50 border-red-200 text-red-800"}`,
						children: [downloadMsg.kind === "success" ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-4 h-4 shrink-0 text-[#0D5C2F]" }) : /* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 text-red-700" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: downloadMsg.text })]
					}),
					canDownloadSlip && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "no-print space-y-2.5",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "flex flex-wrap items-center justify-between gap-2",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
									className: "font-display text-sm font-bold text-[#083D1F]",
									children: isLive ? "Verified Slip Preview (From Verification Server)" : "Slip Preview (Mock Mode)"
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex items-center gap-2",
									children: [previewBlobUrl && /* @__PURE__ */ import_jsx_runtime.jsxs("a", {
										href: previewBlobUrl,
										target: "_blank",
										rel: "noopener noreferrer",
										className: "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:border-[#0D5C2F] text-xs font-semibold text-[#083D1F]",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(ExternalLink, { className: "w-3.5 h-3.5" }), "Open Full Preview"]
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: loadOfficialSlipPreview,
										disabled: previewLoading,
										className: "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:border-[#0D5C2F] text-xs font-semibold text-slate-700 disabled:opacity-60",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(RefreshCw, { className: `w-3.5 h-3.5 ${previewLoading ? "animate-spin" : ""}` }), "Refresh"]
									})]
								})]
							}),
							previewLoading && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl border border-slate-200 bg-slate-50 h-64 flex flex-col items-center justify-center gap-2 text-xs text-slate-600",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-6 h-6 animate-spin text-[#0D5C2F]" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Loading official verification slip preview…" })]
							}),
							!previewLoading && previewError && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col gap-3 text-xs text-amber-950",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex items-start gap-2.5",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-amber-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "min-w-0",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "font-semibold",
												children: "Official Verification Server Slip Not Available"
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "mt-0.5 text-amber-900",
												children: previewError
											}),
											previewDiagnostic && /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
												className: "mt-2 rounded-md bg-amber-100/80 border border-amber-300/70 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-amber-950 break-words",
												children: ["Admin diagnostic: ", previewDiagnostic]
											})
										]
									})]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2 sm:pl-6",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("button", {
										type: "button",
										onClick: loadOfficialSlipPreview,
										className: "px-3.5 py-2 rounded-lg bg-[#0D5C2F] text-white font-semibold whitespace-nowrap",
										children: "Retry Slip"
									}), isLive && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										disabled: downloadingSummary,
										onClick: handleDownloadGeneratedSlip,
										className: "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#0D5C2F] text-[#083D1F] hover:bg-[#EEF6F1] disabled:opacity-60 font-semibold whitespace-nowrap",
										children: [downloadingSummary ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), "Download SmartVarfy Slip (PDF)"]
									})]
								})]
							}),
							!previewLoading && previewBlobUrl && previewPdfBytes && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl border border-slate-300 bg-slate-100 overflow-hidden",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(PdfSlipCanvasViewer, {
									pdfBytes: previewPdfBytes,
									blobUrl: previewBlobUrl,
									title: `Verified Slip Preview ${receipt.reference}`
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
									className: "px-3 py-2 text-[11px] text-slate-600 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: [
										"Source:",
										" ",
										/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
											className: "text-[#083D1F]",
											children: isOfficialProviderPdf ? "Authentic PDF returned directly by Hubbu / NIMC server" : "Mock Test Slip PDF"
										})
									] }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
										className: "text-slate-500",
										children: [
											"Tap ",
											/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "Download Official Slip (PDF)" }),
											" to save the exact unmodified PDF file."
										]
									})]
								})]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs font-medium text-slate-500",
								children: receipt.slipType ? `${receipt.slipType.toUpperCase()} Slip · Verification Record` : "Verification Record"
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
								className: "mt-1 font-display text-xl font-bold text-[#083D1F]",
								children: receipt.serviceName
							}),
							/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "mt-1 font-mono text-xs text-slate-600 tabular-nums",
								children: receipt.reference
							})
						] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "text-left sm:text-right",
							children: [
								/* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: receipt.status }),
								/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "mt-1.5 font-mono text-lg font-semibold text-[#083D1F] tabular-nums",
									children: formatNaira(receipt.amountChargedKobo)
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-xs text-slate-500",
									children: formatDateTime(receipt.completedAt || receipt.createdAt)
								})
							]
						})]
					}),
					receipt.isMockResult && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-lg bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-amber-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "font-semibold",
							children: "Mock Testing Mode Output"
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "mt-0.5 text-amber-800",
							children: "This record was generated in isolated test mode before connecting live provider documentation and credentials. It is not a live government verification result."
						})] })]
					}),
					receipt.decryptionUnavailable && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "rounded-lg bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-amber-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: [
							"The saved encrypted summary could not be decoded after a server restart. Set a permanent ",
							/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "font-mono font-semibold",
								children: "ENCRYPTION_KEY"
							}),
							" in Settings → Secrets so future records remain permanently readable."
						] })]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
								/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-xs text-slate-500",
									children: "Account Holder"
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "font-medium text-slate-900",
									children: receipt.customerName
								}),
								/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-xs text-slate-500",
									children: receipt.customerEmail
								})
							] }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs text-slate-500",
								children: "Category / Environment"
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
								className: "font-medium text-slate-900",
								children: [
									receipt.serviceCategory,
									" · ",
									receipt.environment.toUpperCase()
								]
							})] }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs text-slate-500",
								children: "Masked Identifier"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "font-mono font-medium text-slate-900 tabular-nums",
								children: receipt.maskedIdentifier
							})] }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "text-xs text-slate-500",
								children: "Provider Status"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
								className: "font-mono text-xs font-medium text-slate-900",
								children: receipt.providerStatus || "—"
							})] }),
							/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "sm:col-span-2",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-xs text-slate-500",
									children: "Authorization Statement"
								}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-slate-900",
									children: receipt.consentPurpose
								})]
							}),
							receipt.isRefundable === false && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
								className: "sm:col-span-2 rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900",
								children: "Non-refundable service fee acknowledged at submission."
							})
						]
					}),
					(receipt.photoDataUrl || receipt.authorizedData && Object.keys(receipt.authorizedData).length > 0) && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "pt-5 border-t border-slate-200",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
							className: "font-display text-sm font-semibold text-[#083D1F] mb-3",
							children: "Verified Identity Summary"
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex flex-col sm:flex-row gap-4 items-start",
							children: [receipt.photoDataUrl && /* @__PURE__ */ import_jsx_runtime.jsx("img", {
								src: receipt.photoDataUrl,
								alt: "Verified portrait",
								className: "w-24 h-28 object-cover rounded-xl border border-slate-200 bg-slate-50 shrink-0"
							}), receipt.authorizedData && Object.keys(receipt.authorizedData).length > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("dl", {
								className: "flex-1 w-full divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden",
								children: Object.entries(receipt.authorizedData).map(([key, value]) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex flex-col sm:flex-row sm:justify-between gap-1 px-4 py-2 text-xs sm:text-sm bg-white",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx("dt", {
										className: "text-slate-500",
										children: FIELD_LABELS[key] || key
									}), /* @__PURE__ */ import_jsx_runtime.jsx("dd", {
										className: "font-medium text-slate-900 font-mono text-xs sm:text-sm sm:text-right break-words",
										children: typeof value === "boolean" ? value ? "Matched" : "Not Matched" : String(value ?? "—")
									})]
								}, key))
							})]
						})]
					}),
					receipt.errorMessage && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "rounded-lg bg-red-50 border border-red-200 p-3.5 text-xs text-red-800",
						children: receipt.errorMessage
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("span", {
							className: "inline-flex items-center gap-1.5",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, { className: "w-3.5 h-3.5 text-[#0D5C2F]" }), "Sensitive raw identifiers are masked per NDPC data minimization."]
						}), receipt.retentionExpiresAt && /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
							className: "whitespace-nowrap",
							children: ["Retention ends ", new Date(receipt.retentionExpiresAt).toLocaleDateString("en-NG")]
						})]
					})
				]
			})]
		})
	});
};
// src/pages/CustomerPortal.tsx
var NIN_METHODS = [
	{
		id: "nin",
		label: "NIN Number"
	},
	{
		id: "phone",
		label: "Phone Number"
	},
	{
		id: "tracking_id",
		label: "Tracking ID"
	},
	{
		id: "demographic",
		label: "Demographic Information"
	}
];
var NIN_SLIPS = [
	{
		id: "regular",
		name: "Regular Slip",
		priceKobo: 15e3,
		note: "Includes PDF · Basic NIMC layout"
	},
	{
		id: "standard",
		name: "Standard Slip",
		priceKobo: 15e3,
		note: "Includes PDF · Improved front & back A4 layout"
	},
	{
		id: "premium",
		name: "Premium Slip",
		priceKobo: 15e3,
		note: "Includes PDF · Card layout with QR format"
	},
	{
		id: "vnin",
		name: "VNIN Slip",
		priceKobo: 16e3,
		note: "Includes PDF · Virtual NIN privacy slip"
	}
];
var VALIDATION_TYPES = [
	"No Record Found",
	"SIM Validation",
	"vNIN Validation",
	"Update Records Validation",
	"Bank Validation",
	"Modification Validation",
	"Photographic Error"
];
var NIN_VALIDATION_PRICE_KOBO = {
	"No Record Found": 99900,
	"SIM Validation": 99900,
	"vNIN Validation": 12e4,
	"Update Records Validation": 99900,
	"Bank Validation": 99900,
	"Modification Validation": 99900,
	"Photographic Error": 99900
};
var NIN_SLIP_IMAGES = {
	regular: {
		src: "/assets/slips/regular.png",
		alt: "Regular Slip preview"
	},
	standard: {
		src: "/assets/slips/standard.png",
		alt: "Standard Slip preview"
	},
	premium: {
		src: "/assets/slips/premium.png",
		alt: "Premium Slip preview"
	},
	vnin: {
		src: "/assets/slips/vnin.png",
		alt: "VNIN Slip preview"
	}
};
var SlipPreview = ({ kind }) => {
	const slipImage = NIN_SLIP_IMAGES[kind];
	if (slipImage) return /* @__PURE__ */ import_jsx_runtime.jsx("div", {
		className: "mx-auto flex aspect-[18/11] w-full max-w-[230px] items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm",
		children: /* @__PURE__ */ import_jsx_runtime.jsx("img", {
			src: slipImage.src,
			alt: slipImage.alt,
			className: "h-full w-full object-contain",
			loading: "lazy"
		})
	});
	const isPremium = kind === "bvn-premium";
	const isStandard = kind === "bvn-standard";
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		"aria-label": `${kind.replace("-", " ")} slip preview`,
		className: `relative mx-auto w-full max-w-[230px] overflow-hidden rounded-lg border border-slate-200 bg-white p-2.5 text-left shadow-sm ${isStandard ? "min-h-[112px]" : "min-h-[112px]"}`,
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: `-mx-2.5 -mt-2.5 mb-2 flex items-center justify-between px-2.5 py-2 ${isPremium ? "bg-[#0D5C2F]" : "bg-[#174B36]"}`,
				children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center gap-1.5",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "flex h-5 w-5 items-center justify-center rounded-full bg-white/20 text-[8px] font-black text-white",
						children: "ID"
					}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "text-[7px] font-bold tracking-[0.12em] text-white",
						children: "BANK VERIFICATION"
					})]
				}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
					className: "rounded bg-white/15 px-1.5 py-0.5 text-[6px] font-semibold text-white",
					children: "SAMPLE"
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex gap-2",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: `flex h-[52px] w-[40px] shrink-0 items-center justify-center rounded border text-[18px] border-emerald-100 bg-emerald-50 text-[#0D5C2F]`,
						children: /* @__PURE__ */ import_jsx_runtime.jsx(User, { className: "h-5 w-5" })
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "min-w-0 flex-1 space-y-1.5 pt-0.5",
						children: [
							/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "h-1.5 w-3/4 rounded bg-slate-300" }),
							/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "h-1 w-full rounded bg-slate-200" }),
							/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "h-1 w-4/5 rounded bg-slate-200" }),
							/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "h-1 w-2/3 rounded bg-slate-200" }),
							/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "mt-1 h-1.5 w-1/2 rounded bg-emerald-100" })
						]
					}),
					isPremium && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "grid h-10 w-10 shrink-0 grid-cols-4 gap-px rounded border border-slate-200 bg-white p-1",
						children: Array.from({ length: 16 }, (_, i) => /* @__PURE__ */ import_jsx_runtime.jsx("span", { className: `rounded-[1px] ${[
							0,
							1,
							3,
							4,
							6,
							8,
							9,
							11,
							12,
							14,
							15
						].includes(i) ? "bg-slate-800" : "bg-slate-100"}` }, i))
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "mt-2 flex items-center justify-between border-t border-dashed border-slate-200 pt-1.5",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "h-1 w-1/3 rounded bg-slate-200" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("div", { className: "h-1 w-1/4 rounded bg-slate-200" }),
					/* @__PURE__ */ import_jsx_runtime.jsx("span", {
						className: "text-[6px] font-semibold uppercase tracking-wide text-slate-400",
						children: isPremium ? "QR layout" : isStandard ? "A4 format" : "Basic format"
					})
				]
			})
		]
	});
};
function formatSlipLabel(slip) {
	if (!slip) return "Standard Slip";
	if (slip === "vnin") return "VNIN Slip";
	return `${slip.charAt(0).toUpperCase()}${slip.slice(1)} Slip`;
}
function isSlipExpired(retentionExpiresAt) {
	if (!retentionExpiresAt) return false;
	return new Date(retentionExpiresAt).getTime() < Date.now();
}
var CustomerPortal = ({ user, services, isMockMode, onRefreshUser, onLogout, onSwitchToAdmin, registerBackHandler }) => {
	const [tab, setTabState] = import_react.useState("overview");
	const [ninModInitialMode, setNinModInitialMode] = import_react.useState("standard");
	const [ninModEntryKey, setNinModEntryKey] = import_react.useState(0);
	const [vtuSubTab, setVtuSubTab] = import_react.useState("data");
	const [tabHistory, setTabHistory] = import_react.useState([]);
	const [downloadingSlipRef, setDownloadingSlipRef] = import_react.useState(null);
	const [mobileNavOpen, setMobileNavOpen] = import_react.useState(false);
	const [hideBalance, setHideBalance] = import_react.useState(false);
	const [showConsentModal, setShowConsentModal] = import_react.useState(false);
	const setTab = import_react.useCallback((next) => {
		setTabState((prev) => {
			if (prev === next) return prev;
			setTabHistory((hist) => [...hist.slice(-20), prev]);
			return next;
		});
	}, []);
	const [wallet, setWallet] = import_react.useState({
		currency: "NGN",
		balanceKobo: 0,
		totalFundedKobo: 0,
		totalSpentKobo: 0
	});
	const [stats, setStats] = import_react.useState({
		total: 0,
		succeeded: 0,
		failed: 0,
		pending: 0
	});
	const [recentVerifications, setRecentVerifications] = import_react.useState([]);
	const [notifications, setNotifications] = import_react.useState([]);
	const [history, setHistory] = import_react.useState([]);
	const [successHistoryFilter, setSuccessHistoryFilter] = import_react.useState("ALL");
	const [failedHistoryFilter, setFailedHistoryFilter] = import_react.useState("ALL");
	const [pendingHistoryFilter, setPendingHistoryFilter] = import_react.useState("ALL");
	const [activeHistorySection, setActiveHistorySection] = import_react.useState("successful");
	const [walletTx, setWalletTx] = import_react.useState([]);
	const [payments, setPayments] = import_react.useState([]);
	const [gatewayMode, setGatewayMode] = import_react.useState("sandbox_test");
	const [gatewayKeyNeedsResave, setGatewayKeyNeedsResave] = import_react.useState(false);
	const [loadingData, setLoadingData] = import_react.useState(false);
	const [activeReceipt, setActiveReceipt] = import_react.useState(null);
	const [lastCompletedRef, setLastCompletedRef] = import_react.useState(null);
	const [feedback, setFeedbackState] = import_react.useState(null);
	const setFeedback = import_react.useCallback((next) => {
		setFeedbackState(next);
		if (next) showToast({
			kind: next.kind,
			text: next.text
		});
	}, []);
	const handleBack = import_react.useCallback(() => {
		if (activeReceipt) {
			setActiveReceipt(null);
			return true;
		}
		if (showConsentModal) {
			setShowConsentModal(false);
			return true;
		}
		if (mobileNavOpen) {
			setMobileNavOpen(false);
			return true;
		}
		if (tabHistory.length > 0) {
			const prev = tabHistory[tabHistory.length - 1];
			setTabHistory((h) => h.slice(0, -1));
			setTabState(prev);
			return true;
		}
		if (tab !== "overview") {
			setTabState("overview");
			return true;
		}
		return false;
	}, [
		activeReceipt,
		showConsentModal,
		mobileNavOpen,
		tabHistory,
		tab
	]);
	import_react.useEffect(() => {
		if (!registerBackHandler) return;
		registerBackHandler(handleBack);
		return () => registerBackHandler(null);
	}, [registerBackHandler, handleBack]);
	const [ninMethod, setNinMethod] = import_react.useState("nin");
	const [ninSlip, setNinSlip] = import_react.useState("regular");
	const [ninFields, setNinFields] = import_react.useState({});
	const [ninPin, setNinPin] = import_react.useState("");
	const [ninConsent, setNinConsent] = import_react.useState(false);
	const [bvnSlip, setBvnSlip] = import_react.useState("standard");
	const [bvnModificationType, setBvnModificationType] = import_react.useState("Update Name");
	const [bvnEnrollmentType, setBvnEnrollmentType] = import_react.useState("");
	const [validationType, setValidationType] = import_react.useState(VALIDATION_TYPES[0]);
	const [valNin, setValNin] = import_react.useState("");
	const [valPin, setValPin] = import_react.useState("");
	const [valConsent, setValConsent] = import_react.useState(false);
	const [persTrackingId, setPersTrackingId] = import_react.useState("");
	const [persPin, setPersPin] = import_react.useState("");
	const [persNoRefundAck, setPersNoRefundAck] = import_react.useState(false);
	const [ipeTrackingId, setIpeTrackingId] = import_react.useState("");
	const [ipePin, setIpePin] = import_react.useState("");
	const [ipeNoRefundAck, setIpeNoRefundAck] = import_react.useState(false);
	const [selectedService, setSelectedService] = import_react.useState(null);
	const [formFields, setFormFields] = import_react.useState({});
	const [genericPin, setGenericPin] = import_react.useState("");
	const [genericConsent, setGenericConsent] = import_react.useState(false);
	const [submittingVerify, setSubmittingVerify] = import_react.useState(false);
	const submitLockRef = import_react.useRef(false);
	const completedVerificationCacheRef = import_react.useRef(/* @__PURE__ */ new Map());
	const inFlightVerificationKeysRef = import_react.useRef(/* @__PURE__ */ new Set());
	const [depositAmount, setDepositAmount] = import_react.useState("500");
	const [fundingLoading, setFundingLoading] = import_react.useState(false);
	const [pendingPaymentRef, setPendingPaymentRef] = import_react.useState(null);
	const [paystackCheckoutUrl, setPaystackCheckoutUrl] = import_react.useState(null);
	const isAllowedPaystackUrl = (url) => {
		if (!url) return false;
		try {
			const parsed = new URL(url);
			if (parsed.protocol !== "https:") return false;
			const host = parsed.hostname.toLowerCase();
			return host === "checkout.paystack.com" || host.endsWith(".paystack.com") || host.endsWith(".paystack.co");
		} catch {
			return false;
		}
	};
	const [profileForm, setProfileForm] = import_react.useState({
		fullName: user.fullName,
		phone: user.phone,
		companyName: user.companyName,
		profilePictureDataUrl: user.profilePictureDataUrl || ""
	});
	const [pwForm, setPwForm] = import_react.useState({
		currentPassword: "",
		newPassword: ""
	});
	const [pinForm, setPinForm] = import_react.useState({
		currentPin: "",
		currentPassword: "",
		newPin: "",
		confirmPin: ""
	});
	const [otpInput, setOtpInput] = import_react.useState("");
	const [previewOtp, setPreviewOtp] = import_react.useState(null);
	const [previewVerifyUrl, setPreviewVerifyUrl] = import_react.useState(null);
	const SERVICE_NAME_FALLBACKS = {
		nin_verify: "NIN Verification",
		nin_info_match: "NIN Information Verification",
		bvn_verify: "BVN Verification",
		bvn_info_match: "BVN Information Verification",
		cac_verify: "CAC Business Verification",
		nin_modification: "NIN Modification Request",
		bvn_modification: "BVN Modification Request",
		nin_validation: "NIN Validation",
		nin_personalisation: "NIN Personalisation",
		ipe_clearance: "IPE Clearance",
		bvn_retrieval: "BVN Retrieve"
	};
	const findService = import_react.useCallback((code) => {
		const service = services.find((s) => s.code === code) || services.find((s) => s.name?.trim().toLowerCase() === SERVICE_NAME_FALLBACKS[code]?.toLowerCase());
		return service ? {
			...service,
			code: service.code || code
		} : null;
	}, [services]);
	const loadDashboard = import_react.useCallback(async () => {
		setLoadingData(true);
		try {
			const data = await apiRequest("/api/customer/dashboard");
			setWallet(data.wallet);
			setStats(data.stats);
			setRecentVerifications(data.recentVerifications);
			setNotifications(data.notifications);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not load dashboard."
			});
		} finally {
			setLoadingData(false);
		}
	}, []);
	const loadHistory = import_react.useCallback(async () => {
		try {
			const data = await apiRequest("/api/customer/verifications");
			setHistory(data.verifications);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not load history."
			});
		}
	}, []);
	const loadWallet = import_react.useCallback(async () => {
		try {
			const data = await apiRequest("/api/customer/wallet");
			setWallet(data.wallet);
			setWalletTx(data.transactions);
			setPayments(data.payments);
			setGatewayMode(data.gateway.mode);
			setGatewayKeyNeedsResave(Boolean(data.gateway.keyNeedsResave));
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not load wallet."
			});
		}
	}, []);
	import_react.useEffect(() => {
		loadDashboard();
		if (tab === "history" || tab === "nin-verify" || tab === "ipe-clearance" || tab === "nin-personalisation") loadHistory();
		if (tab === "wallet") loadWallet();
	}, [
		tab,
		loadDashboard,
		loadHistory,
		loadWallet
	]);
	const openReceipt = async (reference) => {
		try {
			const data = await apiRequest(`/api/customer/verifications/${encodeURIComponent(reference)}`);
			setActiveReceipt(data.receipt);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not load receipt."
			});
		}
	};
	const downloadSlip = async (reference, format = "slip") => {
		setFeedback(null);
		setDownloadingSlipRef(reference);
		try {
			const qs = format === "receipt" ? "?format=receipt" : !isMockMode ? "?source=provider" : "";
			const res = await downloadAuthenticatedFile(`/api/customer/verifications/${encodeURIComponent(reference)}/slip${qs}`, `Verify Plus-${reference}-${format}.pdf`);
			setFeedback({
				kind: "success",
				text: res.source?.startsWith("provider_pdf") ? `Downloaded official provider/NIMC slip (${res.filename}).` : `Downloaded ${res.filename}.`
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to download official slip PDF right now."
			});
		} finally {
			setDownloadingSlipRef(null);
		}
	};
	const openGenericService = (code) => {
		if (code === "nin_modification") {
			setFeedback(null);
			setNinModInitialMode("standard");
			setNinModEntryKey((k) => k + 1);
			setTab("nin-modification");
			return;
		}
		const svc = findService(code);
		if (!svc) {
			setFeedback({
				kind: "warning",
				text: "This service is not yet enabled by the administrator. Please check back later."
			});
			return;
		}
		if (svc.isProviderReady === false) {
			setFeedback({
				kind: "warning",
				text: svc.category === "BVN" ? "BVN verification is temporarily unavailable until an authorized live provider is configured. No charge will be made." : "This service is temporarily unavailable right now. Please try again shortly."
			});
			return;
		}
		setSelectedService(svc);
		setFormFields({});
		setGenericPin("");
		setGenericConsent(false);
		setFeedback(null);
		setTab("verify");
	};
	const executeServiceSubmission = async (payload) => {
		if (submitLockRef.current) return;
		if (!user.hasTransactionPin) {
			setFeedback({
				kind: "warning",
				text: "Please create your 4-digit Transaction PIN in Account & Profile → Change PIN before submitting requests."
			});
			setTab("account");
			return;
		}
		if (!/^\d{4}$/.test(payload.transactionPin)) {
			setFeedback({
				kind: "error",
				text: "Enter your 4-digit Transaction PIN."
			});
			return;
		}
		submitLockRef.current = true;
		setFeedback({
			kind: "warning",
			text: "Please wait, verifying..."
		});
		setSubmittingVerify(true);
		let fingerprint = "";
		try {
			const sortedFields = Object.keys(payload.fields).sort().map((k) => [k, (payload.fields[k] || "").trim()]);
			const canonical = JSON.stringify({
				u: user.id,
				s: payload.serviceCode,
				m: payload.verificationMethod || "",
				t: payload.slipType || "",
				f: sortedFields
			});
			fingerprint = canonical;
			if (typeof crypto !== "undefined" && crypto.subtle) {
				const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
				fingerprint = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
			}
			const cached = completedVerificationCacheRef.current.get(fingerprint);
			if (cached && cached.status === "succeeded") {
				const slipLabel = payload.slipType ? formatSlipLabel(payload.slipType) : "Verification Slip";
				setLastCompletedRef({
					reference: cached.reference,
					label: slipLabel,
					isMock: cached.isMockResult
				});
				setFeedback({
					kind: "success",
					text: `Already verified (Ref ${cached.reference}). Reused saved result without charging again.`
				});
				await openReceipt(cached.reference);
				return;
			}
			if (inFlightVerificationKeysRef.current.has(fingerprint)) return;
			inFlightVerificationKeysRef.current.add(fingerprint);
			const stableIdempotencyKey = generateIdempotencyKey("ver");
			const res = await apiRequest("/api/customer/verifications", {
				method: "POST",
				body: JSON.stringify({
					serviceCode: payload.serviceCode,
					fields: payload.fields,
					consentAccepted: true,
					consentPurpose: payload.consentPurpose || "Data owner authorization confirmed",
					slipType: payload.slipType,
					verificationMethod: payload.verificationMethod,
					nonRefundableAccepted: payload.nonRefundableAccepted || false,
					transactionPin: payload.transactionPin,
					idempotencyKey: stableIdempotencyKey
				})
			}, {
				retries: 3,
				onRetry: () => {
					setFeedback({
						kind: "warning",
						text: "Please wait, verifying..."
					});
				}
			});
			await Promise.all([loadDashboard(), loadHistory()]);
			payload.onReset?.();
			if (res.status === "succeeded") {
				completedVerificationCacheRef.current.set(fingerprint, {
					reference: res.reference,
					status: res.status,
					isMockResult: res.isMockResult
				});
				const slipLabel = payload.slipType ? formatSlipLabel(payload.slipType) : "Verification Slip";
				setLastCompletedRef({
					reference: res.reference,
					label: slipLabel,
					isMock: res.isMockResult
				});
				setFeedback({
					kind: "success",
					text: `Request completed (Ref ${res.reference}). ${res.isMockResult ? "Mock test slip preview opened." : "Official verification slip preview opened — review and download."}`
				});
				await openReceipt(res.reference);
			} else if (res.status === "needs_reconciliation") setFeedback({
				kind: "warning",
				text: res.message || res.errorMessage || `Ref ${res.reference} is awaiting confirmation. Check status in History before retrying.`
			});
		} catch (err) {
			await Promise.all([loadDashboard(), loadHistory()]);
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "High traffic, please try again in a few seconds"
			});
		} finally {
			if (fingerprint) inFlightVerificationKeysRef.current.delete(fingerprint);
			submitLockRef.current = false;
			setSubmittingVerify(false);
		}
	};
	const handleNinVerifySubmit = async (e) => {
		e.preventDefault();
		if (!ninConsent) {
			setFeedback({
				kind: "error",
				text: "Confirm that you have obtained authorization from the data owner."
			});
			return;
		}
		await executeServiceSubmission({
			serviceCode: "nin_verify",
			fields: ninFields,
			transactionPin: ninPin,
			slipType: ninSlip,
			verificationMethod: ninMethod,
			consentPurpose: "NIN Verification — Data owner authorization confirmed",
			onReset: () => {
				setNinFields({});
				setNinPin("");
				setNinConsent(false);
			}
		});
	};
	const handleNinValidationSubmit = async (e) => {
		e.preventDefault();
		if (!valConsent) {
			setFeedback({
				kind: "error",
				text: "Confirm that you have obtained authorization from the data owner."
			});
			return;
		}
		await executeServiceSubmission({
			serviceCode: "nin_validation",
			fields: {
				nin: valNin,
				validationType
			},
			transactionPin: valPin,
			verificationMethod: "validation",
			consentPurpose: `NIN Validation (${validationType})`,
			onReset: () => {
				setValNin("");
				setValPin("");
				setValConsent(false);
			}
		});
	};
	const handlePersonalizationSubmit = async (e) => {
		e.preventDefault();
		if (!persNoRefundAck) {
			setFeedback({
				kind: "error",
				text: "Confirm that you understand NIN Personalization is non-refundable."
			});
			return;
		}
		await executeServiceSubmission({
			serviceCode: "nin_personalisation",
			fields: { trackingId: persTrackingId },
			transactionPin: persPin,
			verificationMethod: "tracking_id",
			nonRefundableAccepted: true,
			consentPurpose: "NIN Personalization (Non-refundable policy accepted)",
			onReset: () => {
				setPersTrackingId("");
				setPersPin("");
				setPersNoRefundAck(false);
			}
		});
	};
	const handleIpeSubmit = async (e) => {
		e.preventDefault();
		if (!ipeNoRefundAck) {
			setFeedback({
				kind: "error",
				text: "Confirm that you understand IPE Clearance fees are non-refundable."
			});
			return;
		}
		await executeServiceSubmission({
			serviceCode: "ipe_clearance",
			fields: { trackingId: ipeTrackingId },
			transactionPin: ipePin,
			verificationMethod: "tracking_id",
			nonRefundableAccepted: true,
			consentPurpose: "IPE Clearance (Non-refundable policy accepted)",
			onReset: () => {
				setIpeTrackingId("");
				setIpePin("");
				setIpeNoRefundAck(false);
			}
		});
	};
	const handleGenericSubmit = async (e) => {
		e.preventDefault();
		if (!selectedService) return;
		if (!genericConsent) {
			setFeedback({
				kind: "error",
				text: "Confirm that you have obtained authorization from the data owner."
			});
			return;
		}
		const submissionFields = selectedService.code === "bvn_retrieval" ? {
			...formFields,
			fullName: [formFields.firstName, formFields.lastName].filter(Boolean).join(" ").trim()
		} : selectedService.code === "bvn_modification" ? {
			...formFields,
			modificationField: bvnModificationType,
			enrollmentType: bvnEnrollmentType,
			newValue: [
				formFields.newFirstName,
				formFields.newMiddleName,
				formFields.newSurname,
				formFields.newPhone,
				formFields.newDateOfBirth,
				formFields.newAddress
			].filter((value) => typeof value === "string" && value.trim()).join(" | ")
		} : formFields;
		if (selectedService.code === "bvn_modification" && !bvnEnrollmentType) {
			setFeedback({
				kind: "error",
				text: "Select Enrollment Type before submitting the modification."
			});
			return;
		}
		await executeServiceSubmission({
			serviceCode: selectedService.code,
			fields: submissionFields,
			transactionPin: genericPin,
			verificationMethod: selectedService.category === "BVN" ? "bvn" : selectedService.category === "CAC" ? "rc" : "nin",
			slipType: selectedService.code === "bvn_verify" ? bvnSlip : void 0,
			nonRefundableAccepted: selectedService.isRefundable === false,
			consentPurpose: `${selectedService.name} — Data owner authorization confirmed`,
			onReset: () => {
				setFormFields({});
				setGenericPin("");
				setGenericConsent(false);
			}
		});
	};
	const handleInitFunding = async (e) => {
		e.preventDefault();
		setFeedback(null);
		const amount = Number(depositAmount);
		if (!Number.isFinite(amount) || amount < 500) {
			setFeedback({
				kind: "error",
				text: "Minimum wallet deposit is ₦500."
			});
			return;
		}
		setFundingLoading(true);
		try {
			const res = await apiRequest("/api/customer/wallet/initialize-funding", {
				method: "POST",
				body: JSON.stringify({ amountNaira: amount })
			});
			setPendingPaymentRef(res.payment.reference);
			try {
				sessionStorage.setItem("verifyplus_pending_paystack_ref", res.payment.reference);
			} catch {}
			const safeCheckoutUrl = isAllowedPaystackUrl(res.authorizationUrl) ? res.authorizationUrl : null;
			setPaystackCheckoutUrl(safeCheckoutUrl);
			if (safeCheckoutUrl) {
				window.location.assign(safeCheckoutUrl);
				return;
			}
			setFeedback({
				kind: "success",
				text: res.message
			});
			await Promise.all([loadWallet(), loadDashboard()]);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not initialize Paystack funding."
			});
			setFundingLoading(false);
			return;
		}
		setFundingLoading(false);
	};
	const handleVerifyPaystack = import_react.useCallback(async (ref, silentIfUnpaid = false) => {
		setFundingLoading(true);
		try {
			const res = await apiRequest("/api/customer/wallet/verify-paystack", {
				method: "POST",
				body: JSON.stringify({ reference: ref })
			});
			setPendingPaymentRef(null);
			setPaystackCheckoutUrl(null);
			try {
				sessionStorage.removeItem("verifyplus_pending_paystack_ref");
			} catch {}
			setFeedback({
				kind: "success",
				text: res.message
			});
			await Promise.all([loadWallet(), loadDashboard()]);
		} catch (err) {
			if (!silentIfUnpaid) setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Paystack verification failed."
			});
		} finally {
			setFundingLoading(false);
		}
	}, [loadWallet, loadDashboard]);
	const handleReconcilePendingPaystack = import_react.useCallback(async (silent = false) => {
		if (!silent) setFundingLoading(true);
		try {
			const res = await apiRequest("/api/customer/wallet/reconcile-pending", { method: "POST" });
			if (res.keyNeedsResave) setGatewayKeyNeedsResave(true);
			if (res.credited > 0) {
				setPendingPaymentRef(null);
				setPaystackCheckoutUrl(null);
				try {
					sessionStorage.removeItem("verifyplus_pending_paystack_ref");
				} catch {}
				setFeedback({
					kind: "success",
					text: res.message
				});
				await Promise.all([loadWallet(), loadDashboard()]);
			} else if (!silent) setFeedback({
				kind: res.keyNeedsResave ? "warning" : "success",
				text: res.message
			});
		} catch (err) {
			if (!silent) setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to check pending deposits."
			});
		} finally {
			if (!silent) setFundingLoading(false);
		}
	}, [loadWallet, loadDashboard]);
	import_react.useEffect(() => {
		const params = new URLSearchParams(window.location.search);
		const refFromUrl = params.get("payment_ref") || params.get("reference") || params.get("trxref") || "";
		if (refFromUrl && /^[A-Za-z0-9_-]{5,80}$/.test(refFromUrl)) {
			setTabState("wallet");
			params.delete("payment_ref");
			params.delete("reference");
			params.delete("trxref");
			const nextSearch = params.toString();
			const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
			window.history.replaceState({}, "", nextUrl);
			handleVerifyPaystack(refFromUrl);
			return;
		}
		try {
			const savedRef = sessionStorage.getItem("verifyplus_pending_paystack_ref");
			if (savedRef && /^[A-Za-z0-9_-]{5,80}$/.test(savedRef)) setPendingPaymentRef((prev) => prev || savedRef);
		} catch {}
	}, [handleVerifyPaystack]);
	import_react.useEffect(() => {
		if (!pendingPaymentRef && tab !== "wallet") return;
		let lastCheck = 0;
		const onFocusOrVisible = () => {
			if (document.visibilityState === "hidden") return;
			const now = Date.now();
			if (now - lastCheck < 1e4) return;
			lastCheck = now;
			if (pendingPaymentRef) handleVerifyPaystack(pendingPaymentRef, true);
			else if (tab === "wallet" && gatewayMode === "live_configured") handleReconcilePendingPaystack(true);
		};
		window.addEventListener("focus", onFocusOrVisible);
		document.addEventListener("visibilitychange", onFocusOrVisible);
		return () => {
			window.removeEventListener("focus", onFocusOrVisible);
			document.removeEventListener("visibilitychange", onFocusOrVisible);
		};
	}, [
		pendingPaymentRef,
		tab,
		gatewayMode,
		handleVerifyPaystack,
		handleReconcilePendingPaystack
	]);
	import_react.useEffect(() => {
		if (tab === "wallet" && gatewayMode === "live_configured") {
			if (payments.some((p) => p.status === "pending" && p.gateway === "paystack")) handleReconcilePendingPaystack(true);
		}
	}, [
		tab,
		gatewayMode,
		payments.length,
		handleReconcilePendingPaystack
	]);
	const handleConfirmSandboxPayment = async (ref) => {
		setFundingLoading(true);
		try {
			const res = await apiRequest("/api/customer/wallet/sandbox-confirm", {
				method: "POST",
				body: JSON.stringify({ reference: ref })
			});
			setPendingPaymentRef(null);
			setPaystackCheckoutUrl(null);
			try {
				sessionStorage.removeItem("verifyplus_pending_paystack_ref");
			} catch {}
			setFeedback({
				kind: "success",
				text: res.message
			});
			await Promise.all([loadWallet(), loadDashboard()]);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Confirmation failed."
			});
		} finally {
			setFundingLoading(false);
		}
	};
	const handleSaveProfile = async (e) => {
		e.preventDefault();
		try {
			await apiRequest("/api/auth/profile", {
				method: "PATCH",
				body: JSON.stringify(profileForm)
			});
			await onRefreshUser();
			setFeedback({
				kind: "success",
				text: "Profile updated."
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Update failed."
			});
		}
	};
	const handleSavePin = async (e) => {
		e.preventDefault();
		if (!/^\d{4}$/.test(pinForm.newPin)) {
			setFeedback({
				kind: "error",
				text: "New Transaction PIN must be exactly 4 digits."
			});
			return;
		}
		if (pinForm.newPin !== pinForm.confirmPin) {
			setFeedback({
				kind: "error",
				text: "New PIN and confirmation do not match."
			});
			return;
		}
		try {
			const res = await apiRequest("/api/auth/pin", {
				method: "POST",
				body: JSON.stringify({
					newPin: pinForm.newPin,
					currentPin: pinForm.currentPin,
					currentPassword: pinForm.currentPassword
				})
			});
			setPinForm({
				currentPin: "",
				currentPassword: "",
				newPin: "",
				confirmPin: ""
			});
			await onRefreshUser();
			setFeedback({
				kind: "success",
				text: res.message
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not update Transaction PIN."
			});
		}
	};
	const handleChangePassword = async (e) => {
		e.preventDefault();
		try {
			const res = await apiRequest("/api/auth/change-password", {
				method: "POST",
				body: JSON.stringify(pwForm)
			});
			setPwForm({
				currentPassword: "",
				newPassword: ""
			});
			setFeedback({
				kind: "success",
				text: res.message
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Password change failed."
			});
		}
	};
	const handleRequestOtp = async () => {
		try {
			const res = await apiRequest("/api/auth/request-verification-code", { method: "POST" });
			setPreviewOtp(res.previewVerificationCode || null);
			setPreviewVerifyUrl(res.previewVerificationUrl || null);
			setFeedback({
				kind: res.delivered === false ? "warning" : "success",
				text: res.message
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not send code."
			});
		}
	};
	const handleVerifyOtp = async (e) => {
		e.preventDefault();
		try {
			const res = await apiRequest("/api/auth/verify-code", {
				method: "POST",
				body: JSON.stringify({
					code: otpInput,
					channel: "email"
				})
			});
			setOtpInput("");
			setPreviewOtp(null);
			setPreviewVerifyUrl(null);
			await onRefreshUser();
			setFeedback({
				kind: "success",
				text: res.message
			});
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Invalid code."
			});
		}
	};
	const loadCustomerNotifications = import_react.useCallback(async () => {
		try {
			const data = await apiRequest("/api/customer/notifications");
			setNotifications(data.notifications || []);
		} catch (err) {
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Could not refresh notifications."
			});
		}
	}, [setFeedback]);
	const handleMarkNotificationsRead = async () => {
		const previous = notifications;
		setNotifications((prev) => prev.map((item) => ({
			...item,
			isRead: true
		})));
		try {
			await apiRequest("/api/customer/notifications/mark-read", { method: "POST" });
		} catch (err) {
			setNotifications(previous);
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to mark notifications as read."
			});
		}
	};
	const handleCustomerNotificationClick = import_react.useCallback(async (notification) => {
		if (notification.isRead) return;
		setNotifications((prev) => prev.map((item) => item.id === notification.id ? {
			...item,
			isRead: true
		} : item));
		try {
			await apiRequest(`/api/customer/notifications/${notification.id}/read`, { method: "POST" });
		} catch (err) {
			setNotifications((prev) => prev.map((item) => item.id === notification.id ? {
				...item,
				isRead: false
			} : item));
			setFeedback({
				kind: "error",
				text: err instanceof Error ? err.message : "Unable to mark notification as read."
			});
		}
	}, [setFeedback]);
	const bellNotifications = notifications.filter((n) => isAllowedBellNotification(n.title, n.message));
	const unreadCount = bellNotifications.filter((n) => !n.isRead).length;
	const ninRecent = history.filter((h) => h.serviceCode === "nin_verify" || h.serviceCategory === "NIN").slice(0, 15);
	const ipeRecent = history.filter((h) => h.serviceCode === "ipe_clearance").slice(0, 15);
	const persRecent = history.filter((h) => h.serviceCode === "nin_personalisation").slice(0, 15);
	const filterHistoryForSection = (filter, section) => history.filter((h) => {
		if (section === "successful" && h.status !== "succeeded") return false;
		if (section === "failed" && h.status !== "failed") return false;
		if (section === "pending" && ![
			"pending",
			"processing",
			"needs_reconciliation"
		].includes(h.status)) return false;
		if (filter === "SLIPS") return h.status === "succeeded" && !isSlipExpired(h.retentionExpiresAt);
		if (filter === "PERSONALISATION") return h.serviceCode === "nin_personalisation";
		if (filter === "IPE") return h.serviceCode === "ipe_clearance";
		if (filter === "NIN") return h.serviceCategory === "NIN";
		if (filter === "BVN") return h.serviceCategory === "BVN";
		if (filter === "CAC") return h.serviceCategory === "CAC";
		return true;
	});
	const renderHistorySection = (section) => {
		const isSuccessful = section === "successful";
		const isPending = section === "pending";
		const filter = isSuccessful ? successHistoryFilter : isPending ? pendingHistoryFilter : failedHistoryFilter;
		const setFilter = isSuccessful ? setSuccessHistoryFilter : isPending ? setPendingHistoryFilter : setFailedHistoryFilter;
		const rows = filterHistoryForSection(filter, section);
		return /* @__PURE__ */ import_jsx_runtime.jsxs("section", {
			"aria-labelledby": `${section}-history-heading`,
			className: "space-y-3",
			children: [
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center gap-2",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: `flex h-9 w-9 items-center justify-center rounded-xl ${isSuccessful ? "bg-emerald-100 text-emerald-800" : isPending ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-700"}`,
						children: isSuccessful ? /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "h-5 w-5" }) : isPending ? /* @__PURE__ */ import_jsx_runtime.jsx(Clock, { className: "h-5 w-5" }) : /* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "h-5 w-5" })
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
						id: `${section}-history-heading`,
						className: "font-display text-base font-bold text-[#083D1F]",
						children: isSuccessful ? "Successful Verification" : isPending ? "Pending Verification" : "Failed Verification"
					}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "text-xs text-slate-500",
						children: [
							rows.length,
							" ",
							rows.length === 1 ? "record" : "records"
						]
					})] })]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex flex-wrap items-center justify-between gap-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "flex flex-wrap items-center gap-1 rounded-xl bg-slate-200/70 p-1",
						children: [
							{
								id: "ALL",
								label: "All History"
							},
							{
								id: "SLIPS",
								label: "Completed Slips"
							},
							{
								id: "NIN",
								label: "NIN & Slips"
							},
							{
								id: "BVN",
								label: "BVN"
							},
							{
								id: "CAC",
								label: "CAC"
							},
							{
								id: "IPE",
								label: "IPE Clearance"
							},
							{
								id: "PERSONALISATION",
								label: "Personalization"
							}
						].filter((f) => isSuccessful || f.id !== "SLIPS").map((f) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
							type: "button",
							onClick: () => setFilter(f.id),
							"aria-pressed": filter === f.id,
							className: `rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${filter === f.id ? "bg-white text-[#083D1F] shadow-sm" : "text-slate-600 hover:text-[#083D1F]"}`,
							children: f.label
						}, f.id))
					}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: loadHistory,
						className: "text-xs font-semibold text-[#0D5C2F] hover:underline",
						children: "Refresh"
					})]
				}),
				/* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "overflow-hidden rounded-2xl border border-slate-200 bg-white",
					children: /* @__PURE__ */ import_jsx_runtime.jsx("div", {
						className: "overflow-x-auto",
						children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
							className: "w-full border-collapse text-left text-sm",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
								className: "border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "px-4 py-3",
										children: "Reference / Date"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "px-4 py-3",
										children: "Service"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "px-4 py-3",
										children: "Masked ID"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "px-4 py-3",
										children: "Status"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "px-4 py-3 text-right",
										children: "Cost (₦)"
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("th", {
										className: "px-4 py-3 text-right",
										children: "Action"
									})
								]
							}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
								className: "divide-y divide-slate-100",
								children: rows.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("td", {
									colSpan: 6,
									className: "px-4 py-8 text-center text-xs text-slate-500",
									children: [
										"No records found for this filter in ",
										isSuccessful ? "successful" : isPending ? "pending" : "failed",
										" verifications."
									]
								}) }) : rows.map((row) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
									className: "hover:bg-[#F3F6F4]",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
											className: "whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700",
											children: [row.reference, /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "block font-sans text-[11px] text-slate-500",
												children: formatDateTime(row.createdAt)
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
											className: "whitespace-nowrap px-4 py-3 font-semibold text-[#083D1F]",
											children: [row.serviceName, row.slipType && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "block text-[11px] font-normal text-slate-500",
												children: formatSlipLabel(row.slipType)
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-slate-600",
											children: row.maskedIdentifier
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "px-4 py-3",
											children: /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: row.status })
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("td", {
											className: "whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums",
											children: (row.amountChargedKobo / 100).toFixed(2)
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
											className: "space-x-2 whitespace-nowrap px-4 py-3 text-right",
											children: [row.status === "succeeded" && !isSlipExpired(row.retentionExpiresAt) ? /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												disabled: downloadingSlipRef === row.reference,
												onClick: () => downloadSlip(row.reference, "slip"),
												className: "inline-flex items-center gap-1 rounded-lg bg-[#0D5C2F] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-60",
												children: [downloadingSlipRef === row.reference ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "h-3 w-3 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "h-3 w-3" }), "PDF Slip"]
											}) : /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												disabled: downloadingSlipRef === row.reference,
												onClick: () => downloadSlip(row.reference, "receipt"),
												className: "inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#083D1F] disabled:opacity-60",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "h-3 w-3" }), " Receipt"]
											}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => openReceipt(row.reference),
												className: "text-xs font-semibold text-[#0D5C2F] hover:underline",
												children: "View"
											})]
										})
									]
								}, row.reference))
							})]
						})
					})
				})
			]
		});
	};
	const validationService = findService("nin_validation");
	const selectedValidationPriceKobo = validationService?.validationPricesJson?.[validationType] ?? NIN_VALIDATION_PRICE_KOBO[validationType] ?? validationService?.priceKobo ?? 99900;
	const minimumValidationPriceKobo = Math.min(...VALIDATION_TYPES.map((type) => validationService?.validationPricesJson?.[type] ?? NIN_VALIDATION_PRICE_KOBO[type] ?? validationService?.priceKobo ?? 99900));
	const ninVerificationPriceKobo = findService("nin_verify")?.priceKobo ?? 15e3;
	const activeSlipPrice = ninVerificationPriceKobo;
	const personalisationService = findService("nin_personalisation");
	const ipeService = findService("ipe_clearance");
	const ninModService = findService("nin_modification");
	const ninModConfiguredPrices = Object.values(ninModService?.validationPricesJson || {}).filter((price) => Number.isFinite(price) && price > 0);
	const minimumModificationPriceKobo = ninModConfiguredPrices.length ? Math.min(...ninModConfiguredPrices) : ninModService?.priceKobo ?? 55e4;
	const attestationPriceKobo = ninModService?.validationPricesJson?.["attestation_form"] ?? 18e5;
	const delinkModPrices = [
		"delink_dob",
		"delink_name",
		"delink_phone",
		"delink_address"
	].map((k) => ninModService?.validationPricesJson?.[k]).filter((p) => typeof p === "number" && p > 0);
	const minimumDelinkModPriceKobo = delinkModPrices.length ? Math.min(...delinkModPrices) : 18e5;
	const selfUnlinkPrices = ["delink_email", "recover_email"].map((k) => ninModService?.validationPricesJson?.[k]).filter((p) => typeof p === "number" && p > 0);
	const minimumSelfUnlinkPriceKobo = selfUnlinkPrices.length ? Math.min(...selfUnlinkPrices) : 45e4;
	const navItems = [
		{
			id: "overview",
			label: "Dashboard",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(LayoutDashboard, { className: "w-4 h-4" })
		},
		{
			id: "megadata4u",
			label: "Virtual Purchases",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(Smartphone, { className: "w-4 h-4" })
		},
		{
			id: "nin-verify",
			label: "NIN Verification",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(IdCard, { className: "w-4 h-4" })
		},
		{
			id: "nin-validation",
			label: "NIN Validation",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(SearchCheck, { className: "w-4 h-4" })
		},
		{
			id: "nin-modification",
			label: "NIN Modification",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(ClipboardList, { className: "w-4 h-4" })
		},
		{
			id: "nin-personalisation",
			label: "Personalization",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(FileBadge2, { className: "w-4 h-4" })
		},
		{
			id: "ipe-clearance",
			label: "IPE Clearance",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, { className: "w-4 h-4" })
		},
		{
			id: "wallet",
			label: "Wallet & Funding",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(Wallet, { className: "w-4 h-4" })
		},
		{
			id: "history",
			label: "History & Slips",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(History, { className: "w-4 h-4" })
		},
		{
			id: "developer-api",
			label: "Developer API",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(CodeXml, { className: "w-4 h-4" })
		},
		{
			id: "account",
			label: "Account & PIN",
			icon: /* @__PURE__ */ import_jsx_runtime.jsx(User, { className: "w-4 h-4" })
		}
	];
	const pageTitle = tab === "verify" ? selectedService?.name || "Service Request" : navItems.find((n) => n.id === tab)?.label || "Dashboard";
	const SidebarContent = /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "flex flex-col h-full bg-[#083D1F] text-white",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "h-16 px-5 flex items-center justify-between border-b border-white/10",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(BrandMark, { tone: "dark" }), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					onClick: () => setMobileNavOpen(false),
					"aria-label": "Close navigation",
					className: "lg:hidden p-1.5 text-emerald-100 hover:text-white",
					children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-5 h-5" })
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "px-4 py-4 border-b border-white/10",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-[11px] text-emerald-200/80",
						children: "Wallet Balance"
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "mt-0.5 font-mono text-xl font-bold text-white tabular-nums",
						children: hideBalance ? "••••••" : formatNaira(wallet.balanceKobo)
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "mt-2.5 grid grid-cols-2 gap-2 rounded-lg bg-white/10 px-2.5 py-2 text-[10px] text-emerald-100",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "min-w-0",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "block text-emerald-200/75",
								children: "Total Funded"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("strong", {
								className: "font-mono text-[11px] font-semibold text-white tabular-nums truncate block",
								children: hideBalance ? "••••" : formatNaira(wallet.totalFundedKobo)
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "min-w-0 border-l border-white/15 pl-2",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
								className: "block text-emerald-200/75",
								children: "Total Spent"
							}), /* @__PURE__ */ import_jsx_runtime.jsx("strong", {
								className: "font-mono text-[11px] font-semibold text-white tabular-nums truncate block",
								children: hideBalance ? "••••" : formatNaira(wallet.totalSpentKobo)
							})]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: () => {
							setTab("wallet");
							setMobileNavOpen(false);
						},
						className: "mt-2.5 w-full py-2 rounded-lg bg-white text-[#0D5C2F] hover:bg-emerald-50 text-xs font-semibold transition-colors",
						children: "Fund Wallet"
					})
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("nav", {
				className: "flex-1 overflow-y-auto p-3 space-y-1",
				children: [navItems.map((item) => {
					const active = tab === item.id;
					return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
						type: "button",
						onClick: () => {
							if (item.id === "nin-modification") {
								setNinModInitialMode("standard");
								setNinModEntryKey((k) => k + 1);
							}
							setTab(item.id);
							setMobileNavOpen(false);
						},
						className: `w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left min-h-[42px] ${active ? "bg-white/15 text-white" : "text-emerald-100/85 hover:bg-white/10 hover:text-white"}`,
						children: [item.icon, /* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "truncate",
							children: item.label
						})]
					}, item.id);
				}), onSwitchToAdmin && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
					type: "button",
					onClick: onSwitchToAdmin,
					className: "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-emerald-200 hover:bg-white/10 transition-colors text-left mt-3 border-t border-white/10 pt-3",
					children: [/* @__PURE__ */ import_jsx_runtime.jsx(ShieldCheck, { className: "w-4 h-4" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Admin Console" })]
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "mx-3 mb-3 rounded-xl bg-white/10 p-3 text-[11px] text-emerald-50 space-y-1.5",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "flex items-center gap-2 font-semibold text-white",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx(MessageCircle, { className: "w-3.5 h-3.5 text-emerald-200 shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "Need help?" })]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("p", {
						className: "text-emerald-100/85 leading-snug",
						children: "Questions on verifications or wallet funding? Reach our support desk."
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
						className: "truncate",
						children: ["Email: ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
							className: "font-semibold text-white",
							children: "support@verifyplus.com.ng"
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: [
						"WhatsApp:",
						" ",
						/* @__PURE__ */ import_jsx_runtime.jsx("a", {
							href: "https://wa.me/2348137663316",
							target: "_blank",
							rel: "noopener noreferrer",
							className: "font-semibold text-white underline hover:text-emerald-100",
							children: "+234 813 766 3316"
						})
					] })
				]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "p-4 border-t border-white/10 space-y-3",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx(PWAInstallButton, { variant: "sidebar" }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
					className: "flex items-center justify-between gap-2 text-xs",
					children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
						className: "min-w-0",
						children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "font-semibold text-white truncate",
							children: user.fullName
						}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
							className: "text-emerald-200/80 truncate",
							children: user.email
						})]
					}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
						type: "button",
						onClick: onLogout,
						"aria-label": "Sign out",
						className: "p-2 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 shrink-0",
						children: /* @__PURE__ */ import_jsx_runtime.jsx(LogOut, { className: "w-4 h-4" })
					})]
				})]
			})
		]
	});
	return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
		className: "min-h-screen bg-[#F3F6F4] flex text-[#0F2318]",
		children: [
			/* @__PURE__ */ import_jsx_runtime.jsx("aside", {
				className: "hidden lg:block w-64 shrink-0 sticky top-0 h-screen",
				children: SidebarContent
			}),
			mobileNavOpen && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "fixed inset-0 z-50 lg:hidden flex",
				children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
					className: "w-72 max-w-[85vw] h-full shadow-2xl",
					children: SidebarContent
				}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
					type: "button",
					"aria-label": "Close drawer backdrop",
					onClick: () => setMobileNavOpen(false),
					className: "flex-1 bg-black/55"
				})]
			}),
			/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
				className: "flex-1 min-w-0 flex flex-col",
				children: [
					/* @__PURE__ */ import_jsx_runtime.jsxs("header", {
						className: "sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4",
						children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center gap-2 min-w-0",
							children: [tab !== "overview" ? /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: handleBack,
								"aria-label": "Go back",
								className: "inline-flex items-center gap-1 px-2.5 py-2 -ml-2 rounded-lg text-xs font-semibold text-[#0D5C2F] hover:bg-[#EEF6F1] min-h-[40px] shrink-0",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-4 h-4" }), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
									className: "hidden sm:inline",
									children: "Back"
								})]
							}) : /* @__PURE__ */ import_jsx_runtime.jsx("button", {
								type: "button",
								onClick: () => setMobileNavOpen(true),
								"aria-label": "Open menu",
								className: "lg:hidden p-2 -ml-2 text-slate-700 hover:text-[#083D1F] min-h-[44px] min-w-[44px] flex items-center justify-center",
								children: /* @__PURE__ */ import_jsx_runtime.jsx(Menu, { className: "w-5 h-5" })
							}), /* @__PURE__ */ import_jsx_runtime.jsx("h1", {
								className: "font-display text-lg font-bold text-[#083D1F] truncate",
								children: pageTitle
							})]
						}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
							className: "flex items-center gap-3 shrink-0",
							children: [/* @__PURE__ */ import_jsx_runtime.jsx(NotificationBellMenu, {
								serverNotifications: notifications,
								onMarkServerRead: handleMarkNotificationsRead,
								onNotificationClick: handleCustomerNotificationClick,
								onRefreshServer: loadCustomerNotifications,
								footerLabel: "Open Account & All Notifications",
								onFooterClick: () => setTab("account")
							}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "hidden sm:block text-right leading-tight",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-xs font-semibold text-[#083D1F] truncate max-w-[140px]",
									children: user.fullName
								}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
									className: "text-[11px] text-slate-500",
									children: "Customer Account"
								})]
							})]
						})]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsxs("main", {
						className: "flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6 pb-20 lg:pb-10",
						children: [
							!user.hasTransactionPin && tab !== "account" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl bg-amber-50 border border-amber-200 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex items-start gap-2.5",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(KeyRound, { className: "w-4 h-4 shrink-0 mt-0.5 text-amber-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-semibold",
										children: "Set Your 4-Digit Transaction PIN:"
									}), " Required before submitting any NIN, BVN, Validation, Personalization, or IPE Clearance request."] })]
								}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
									type: "button",
									onClick: () => setTab("account"),
									className: "px-3.5 py-2 rounded-lg bg-[#0D5C2F] text-white font-semibold whitespace-nowrap self-start sm:self-auto",
									children: "Create PIN"
								})]
							}),
							isMockMode && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900",
								children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-amber-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("span", { children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-semibold",
										children: "Test Mode Active:"
									}),
									" Connect live Hubbu endpoint paths in Admin Console → API Management. Numbers ending in ",
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-mono font-semibold",
										children: "9999"
									}),
									" simulate a failure; ",
									/* @__PURE__ */ import_jsx_runtime.jsx("span", {
										className: "font-mono font-semibold",
										children: "8888"
									}),
									" simulate timeout reconciliation."
								] })]
							}),
							lastCompletedRef && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "rounded-xl bg-[#EEF6F1] border border-[#0D5C2F]/30 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "text-xs text-[#083D1F]",
									children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "font-bold flex items-center gap-1.5",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-4 h-4 text-[#0D5C2F]" }), lastCompletedRef.isMock ? `${lastCompletedRef.label} Ready (Mock)` : `Official ${lastCompletedRef.label} Ready`]
									}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
										className: "font-mono text-[11px] text-slate-600 mt-0.5",
										children: ["Ref: ", lastCompletedRef.reference]
									})]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => openReceipt(lastCompletedRef.reference),
											className: "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] text-white text-xs font-semibold",
											children: "Preview Official Slip"
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											disabled: downloadingSlipRef === lastCompletedRef.reference,
											onClick: () => downloadSlip(lastCompletedRef.reference, "slip"),
											className: "inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#0D5C2F]/40 hover:border-[#0D5C2F] text-xs font-semibold text-[#083D1F] disabled:opacity-60",
											children: [downloadingSlipRef === lastCompletedRef.reference ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), "Download PDF"]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "button",
											onClick: () => setLastCompletedRef(null),
											"aria-label": "Dismiss download banner",
											className: "p-1 text-slate-500 hover:text-slate-800",
											children: /* @__PURE__ */ import_jsx_runtime.jsx(X, { className: "w-4 h-4" })
										})
									]
								})]
							}),
							tab === "overview" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-6",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "flex flex-col sm:flex-row sm:items-end justify-between gap-3",
										children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h2", {
											className: "font-display text-2xl sm:text-3xl font-bold text-[#083D1F]",
											children: ["Welcome back, ", user.fullName]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "mt-1 text-xs text-slate-600",
											children: user.lastLoginAt ? `Last login: ${formatDateTime(user.lastLoginAt)}` : `Signed in as ${user.email}`
										})] })
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx(CentralProviderWalletPanel, {
										showProviders: Boolean(user.admin),
										walletBalanceKobo: wallet.balanceKobo,
										hideBalance,
										onToggleHideBalance: () => setHideBalance((v) => !v),
										onFundWallet: () => setTab("wallet"),
										onFundingHistory: () => setTab("wallet"),
										onRefreshWallet: loadDashboard,
										loadingWallet: loadingData
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 space-y-8",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsx("div", {
												className: "flex items-center justify-between gap-3",
												children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
													className: "font-display text-lg font-bold text-[#083D1F]",
													children: "All Services"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs text-slate-500 mt-0.5",
													children: "Select any identity service or account tool below."
												})] })
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "space-y-3",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("h4", {
													className: "font-display text-sm font-semibold text-[#083D1F]",
													children: "NIMC / NIN Services"
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/nin-card.png",
															imageAlt: "NIN Verification card",
															imageVariant: "card",
															label: "NIN Verification",
															sub: `From ${formatNaira(ninVerificationPriceKobo)}`,
															onClick: () => setTab("nin-verify")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/nin-validation.png",
															imageAlt: "NIN Validation",
															label: "NIN Validation",
															sub: `From ${formatNaira(minimumValidationPriceKobo)}`,
															onClick: () => setTab("nin-validation")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/nin-modification.png",
															imageAlt: "NIN Modification",
															label: "NIN Modification",
															sub: `From ${formatNaira(minimumModificationPriceKobo)}`,
															onClick: () => {
																setNinModInitialMode("standard");
																setNinModEntryKey((k) => k + 1);
																setTab("nin-modification");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/attestation.png",
															imageAlt: "Attestation",
															label: "Attestation",
															sub: formatNaira(attestationPriceKobo),
															onClick: () => {
																setNinModInitialMode("attestation");
																setNinModEntryKey((k) => k + 1);
																setTab("nin-modification");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/delink-mod.png",
															imageAlt: "Mod with Delink_issue",
															label: "Mod with Delink_issue",
															sub: `From ${formatNaira(minimumDelinkModPriceKobo)}`,
															onClick: () => {
																setNinModInitialMode("delink_mod");
																setNinModEntryKey((k) => k + 1);
																setTab("nin-modification");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/delink-mod.png",
															imageAlt: "Self_Service Unlinking",
															label: "Self_Service Unlinking",
															sub: `From ${formatNaira(minimumSelfUnlinkPriceKobo)}`,
															onClick: () => {
																setNinModInitialMode("self_unlinking");
																setNinModEntryKey((k) => k + 1);
																setTab("nin-modification");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/personalization.png",
															imageAlt: "NIN Personalization",
															label: "Personalization",
															sub: personalisationService ? formatNaira(personalisationService.priceKobo) : "₦230",
															onClick: () => setTab("nin-personalisation")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/ipe-clearance.png",
															imageAlt: "IPE Clearance",
															label: "IPE Clearance",
															sub: ipeService ? formatNaira(ipeService.priceKobo) : "₦499",
															onClick: () => setTab("ipe-clearance")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/slip-history.png",
															imageAlt: "Slip History",
															label: "Slip History",
															sub: "Download PDF",
															onClick: () => {
																setSuccessHistoryFilter("NIN");
																setFailedHistoryFilter("NIN");
																setTab("history");
															}
														})
													]
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "space-y-3 pt-4 border-t border-slate-100",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex items-center justify-between gap-3",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("h4", {
														className: "font-display text-sm font-semibold text-[#083D1F]",
														children: "Virtual Purchases"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => {
															setVtuSubTab("data");
															setTab("megadata4u");
														},
														className: "text-xs font-semibold text-[#0D5C2F] hover:underline",
														children: "Open all"
													})]
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/data.png",
															imageAlt: "Buy Data",
															label: "Data Bundles",
															sub: "MTN · Airtel · Glo",
															onClick: () => {
																setVtuSubTab("data");
																setTab("megadata4u");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/airtime.png",
															imageAlt: "Airtime TopUp",
															label: "Airtime",
															sub: "From ₦50",
															onClick: () => {
																setVtuSubTab("airtime");
																setTab("megadata4u");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/cable.png",
															imageAlt: "Cable TV Subscription",
															label: "Cable TV",
															sub: "GOtv · DStv",
															onClick: () => {
																setVtuSubTab("cable");
																setTab("megadata4u");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/electricity.png",
															imageAlt: "Electricity Bills",
															label: "Electricity",
															sub: "Prepaid/Postpaid",
															onClick: () => {
																setVtuSubTab("electricity");
																setTab("megadata4u");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/exam.png",
															imageAlt: "Exam Result Checker",
															label: "Exam PINs",
															sub: "Coming Soon",
															onClick: () => {
																setVtuSubTab("exam");
																setTab("megadata4u");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/vtu-orders.png",
															imageAlt: "VTU Orders",
															label: "VTU Orders",
															sub: "Tokens & history",
															onClick: () => {
																setVtuSubTab("history");
																setTab("megadata4u");
															}
														})
													]
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "space-y-3 pt-4 border-t border-slate-100",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("h4", {
													className: "font-display text-sm font-semibold text-[#083D1F]",
													children: "BVN Services"
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/bvn-card.png",
															imageAlt: "BVN Verification card",
															imageVariant: "card",
															label: "BVN Verification",
															sub: "Verify 11-digit BVN",
															onClick: () => openGenericService("bvn_verify")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/bvn-retrieve.png",
															imageAlt: "BVN Retrieve",
															label: "BVN Retrieve",
															sub: "Lookup BVN",
															onClick: () => openGenericService("bvn_retrieval")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/bvn-modification.png",
															imageAlt: "BVN Modification",
															label: "BVN Modification",
															sub: "Record correction",
															onClick: () => openGenericService("bvn_modification")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/bvn-match.png",
															imageAlt: "BVN Info Match",
															label: "BVN Info Match",
															sub: "Name & DOB check",
															onClick: () => openGenericService("bvn_info_match")
														})
													]
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "space-y-3 pt-4 border-t border-slate-100",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("h4", {
													className: "font-display text-sm font-semibold text-[#083D1F]",
													children: "CAC Services"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5",
													children: /* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
														imageSrc: "/assets/services/cac-verify.png",
														imageAlt: "CAC Verification",
														label: "CAC Verification",
														sub: "RC / BN Lookup",
														onClick: () => openGenericService("cac_verify")
													})
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "space-y-3 pt-4 border-t border-slate-100",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("h4", {
													className: "font-display text-sm font-semibold text-[#083D1F]",
													children: "Account & Profile"
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2.5",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/profile.png",
															imageAlt: "My Profile",
															label: "My Profile",
															onClick: () => setTab("account")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/change-pin.png",
															imageAlt: "Change PIN",
															label: "Change PIN",
															onClick: () => setTab("account")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/developer-api.png",
															imageAlt: "Developer API",
															label: "Developer API",
															onClick: () => setTab("developer-api")
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/history.png",
															imageAlt: "History",
															label: "History",
															onClick: () => {
																setSuccessHistoryFilter("ALL");
																setFailedHistoryFilter("ALL");
																setTab("history");
															}
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx(ServiceTile, {
															imageSrc: "/assets/services/personalization-history.png",
															imageAlt: "Personalization History",
															label: "Personalization History",
															onClick: () => {
																setSuccessHistoryFilter("PERSONALISATION");
																setFailedHistoryFilter("PERSONALISATION");
																setTab("history");
															}
														})
													]
												})]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-2 lg:grid-cols-4 gap-3",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: () => {
													setSuccessHistoryFilter("ALL");
													setFailedHistoryFilter("ALL");
													setActiveHistorySection("successful");
													setTab("history");
												},
												className: "group rounded-2xl bg-white border border-slate-200 hover:border-[#0D5C2F] hover:shadow-sm p-4 text-left transition-all",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex items-center justify-between gap-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "text-xs font-medium text-slate-500",
														children: "Total Verifications"
													}), /* @__PURE__ */ import_jsx_runtime.jsx(ArrowRight, { className: "w-3.5 h-3.5 text-slate-300 group-hover:text-[#0D5C2F] transition-colors" })]
												}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-bold text-[#083D1F] tabular-nums",
													children: stats.total
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: () => {
													setPendingHistoryFilter("ALL");
													setActiveHistorySection("pending");
													setTab("history");
												},
												className: "group rounded-2xl bg-white border border-slate-200 hover:border-amber-500 hover:shadow-sm p-4 text-left transition-all",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex items-center justify-between gap-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "text-xs font-medium text-slate-500",
														children: "Pending Requests"
													}), /* @__PURE__ */ import_jsx_runtime.jsx(ArrowRight, { className: "w-3.5 h-3.5 text-slate-300 group-hover:text-amber-600 transition-colors" })]
												}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums",
													children: stats.pending
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: () => {
													setSuccessHistoryFilter("ALL");
													setFailedHistoryFilter("ALL");
													setActiveHistorySection("successful");
													setTab("history");
												},
												className: "group rounded-2xl bg-white border border-slate-200 hover:border-[#0D5C2F] hover:shadow-sm p-4 text-left transition-all",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex items-center justify-between gap-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "text-xs font-medium text-slate-500",
														children: "Succeeded"
													}), /* @__PURE__ */ import_jsx_runtime.jsx(ArrowRight, { className: "w-3.5 h-3.5 text-slate-300 group-hover:text-[#0D5C2F] transition-colors" })]
												}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-bold text-[#0D5C2F] tabular-nums",
													children: stats.succeeded
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
												type: "button",
												onClick: () => {
													setFailedHistoryFilter("ALL");
													setActiveHistorySection("failed");
													setTab("history");
												},
												className: "group rounded-2xl bg-white border border-slate-200 hover:border-red-400 hover:shadow-sm p-4 text-left transition-all",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex items-center justify-between gap-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "text-xs font-medium text-slate-500",
														children: "Failed"
													}), /* @__PURE__ */ import_jsx_runtime.jsx(ArrowRight, { className: "w-3.5 h-3.5 text-slate-300 group-hover:text-red-600 transition-colors" })]
												}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1.5 font-mono text-2xl font-bold text-red-700 tabular-nums",
													children: stats.failed
												})]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-2xl bg-white border border-slate-200 overflow-hidden",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "px-5 py-4 border-b border-slate-200 flex items-center justify-between",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
												className: "font-display text-sm font-bold text-[#083D1F]",
												children: "Recent Activity"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => {
													setSuccessHistoryFilter("ALL");
													setFailedHistoryFilter("ALL");
													setTab("history");
												},
												className: "text-xs font-semibold text-[#0D5C2F] hover:underline",
												children: "View all"
											})]
										}), recentVerifications.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "p-6 text-sm text-slate-500",
											children: "No requests yet. Fund your wallet and select any service above."
										}) : /* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "divide-y divide-slate-100",
											children: recentVerifications.slice(0, 8).map((item) => {
												const expired = isSlipExpired(item.retentionExpiresAt);
												return /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "px-5 py-3.5 hover:bg-[#F3F6F4] flex flex-wrap items-center justify-between gap-3",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														onClick: () => openReceipt(item.reference),
														className: "min-w-0 text-left flex-1",
														children: [/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
															className: "text-sm font-semibold text-[#083D1F] truncate",
															children: [item.serviceName, item.slipType ? ` · ${formatSlipLabel(item.slipType)}` : ""]
														}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
															className: "text-xs font-mono text-slate-500 truncate",
															children: [
																item.maskedIdentifier,
																" · ",
																formatDateTime(item.createdAt)
															]
														})]
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-center gap-3 shrink-0",
														children: [item.status === "succeeded" && !expired && /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
															type: "button",
															disabled: downloadingSlipRef === item.reference,
															onClick: () => downloadSlip(item.reference, "slip"),
															className: "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] text-white text-xs font-semibold disabled:opacity-60",
															children: [downloadingSlipRef === item.reference ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-3 h-3 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3 h-3" }), "Slip PDF"]
														}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
															type: "button",
															onClick: () => openReceipt(item.reference),
															className: "text-right space-y-0.5",
															children: [/* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: item.status }), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
																className: "font-mono text-xs font-semibold text-slate-700 tabular-nums",
																children: formatNaira(item.amountChargedKobo)
															})]
														})]
													})]
												}, item.reference);
											})
										})]
									})
								]
							}),
							tab === "megadata4u" && /* @__PURE__ */ import_jsx_runtime.jsx(CustomerVtuPanel, {
								walletBalanceKobo: wallet.balanceKobo,
								initialTab: vtuSubTab,
								onGoToWallet: () => setTab("wallet"),
								onGoToAccount: () => setTab("account"),
								onBalanceChanged: loadDashboard
							}),
							tab === "nin-verify" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-6",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "flex items-center justify-between gap-4",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											onClick: handleBack,
											className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), " Back to Dashboard"]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
											className: "text-xs text-slate-600",
											children: ["Balance: ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
												className: "font-mono font-bold text-[#083D1F] tabular-nums",
												children: formatNaira(wallet.balanceKobo)
											})]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 space-y-6",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
												className: "font-display text-2xl font-bold text-[#083D1F]",
												children: "NIN Verification"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "mt-1 text-sm text-slate-600 max-w-2xl",
												children: "Verify a National Identification Number (NIN) using your preferred method. Select a slip type, provide the required details, confirm authorization and enter your 4-digit transaction PIN."
											})] }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "space-y-2.5",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs font-semibold text-slate-700",
													children: "1. Choose Verification Method"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "grid grid-cols-2 sm:grid-cols-4 gap-2.5",
													children: NIN_METHODS.map((m) => {
														const active = ninMethod === m.id;
														return /* @__PURE__ */ import_jsx_runtime.jsx("button", {
															type: "button",
															onClick: () => {
																setNinMethod(m.id);
																if (m.id === "demographic") setNinSlip("premium");
																setNinFields({});
															},
															className: `px-3.5 py-3 rounded-xl text-xs font-semibold border transition-colors min-h-[44px] ${active ? "bg-[#0D5C2F] text-white border-[#0D5C2F]" : "bg-white text-slate-800 border-slate-200 hover:border-[#0D5C2F]"}`,
															children: m.label
														}, m.id);
													})
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "space-y-2.5",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-xs font-semibold text-slate-700",
													children: "2. Select Slip Type"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													className: "grid grid-cols-2 lg:grid-cols-4 gap-2.5",
													children: NIN_SLIPS.filter((s) => ninMethod !== "demographic" || s.id === "premium").map((s) => {
														const active = ninSlip === s.id;
														return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
															type: "button",
															"aria-pressed": active,
															onClick: () => setNinSlip(s.id),
															className: `rounded-xl p-3 border text-left transition-all space-y-2 ${active ? "bg-[#EEF6F1] border-[#0D5C2F] ring-2 ring-[#0D5C2F]/20 shadow-sm" : "bg-white border-slate-200 hover:border-[#0D5C2F]/50"}`,
															children: [
																/* @__PURE__ */ import_jsx_runtime.jsx(SlipPreview, { kind: s.id }),
																/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																	className: "flex items-start justify-between gap-2",
																	children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
																		className: "font-display text-sm font-bold text-[#083D1F]",
																		children: s.name
																	}), active && /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "h-4 w-4 shrink-0 text-[#0D5C2F]" })]
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("p", {
																	className: "font-mono text-lg font-bold text-[#0D5C2F] tabular-nums",
																	children: formatNaira(ninVerificationPriceKobo)
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("p", {
																	className: "text-[11px] font-medium text-slate-600",
																	children: s.note
																})
															]
														}, s.id);
													})
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
												onSubmit: handleNinVerifySubmit,
												className: "pt-5 border-t border-slate-200 space-y-4",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
														children: [
															ninMethod === "nin" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																className: "block text-xs font-semibold text-slate-700 mb-1.5",
																children: "NIN Number"
															}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "text",
																required: true,
																maxLength: 11,
																inputMode: "numeric",
																placeholder: "Enter 11-digit NIN",
																value: ninFields.nin || "",
																onChange: (e) => setNinFields({ nin: e.target.value.replace(/\D/g, "") }),
																className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none focus:ring-2 focus:ring-[#0D5C2F]/15"
															})] }),
															ninMethod === "phone" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																className: "block text-xs font-semibold text-slate-700 mb-1.5",
																children: "Phone Number"
															}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "tel",
																required: true,
																placeholder: "Enter linked phone number",
																value: ninFields.phone || "",
																onChange: (e) => setNinFields({ phone: e.target.value.replace(/[^\d]/g, "") }),
																className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none focus:ring-2 focus:ring-[#0D5C2F]/15"
															})] }),
															ninMethod === "tracking_id" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																className: "block text-xs font-semibold text-slate-700 mb-1.5",
																children: "Tracking ID"
															}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "text",
																required: true,
																placeholder: "Enter Tracking ID",
																value: ninFields.trackingId || "",
																onChange: (e) => setNinFields({ trackingId: e.target.value }),
																className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none focus:ring-2 focus:ring-[#0D5C2F]/15"
															})] }),
															ninMethod === "demographic" && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
																/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																	className: "block text-xs font-semibold text-slate-700 mb-1.5",
																	children: "First Name"
																}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																	type: "text",
																	required: true,
																	placeholder: "First name",
																	value: ninFields.firstName || "",
																	onChange: (e) => setNinFields((p) => ({
																		...p,
																		firstName: e.target.value
																	})),
																	className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm focus:border-[#0D5C2F] focus:outline-none"
																})] }),
																/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																	className: "block text-xs font-semibold text-slate-700 mb-1.5",
																	children: "Last Name"
																}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																	type: "text",
																	required: true,
																	placeholder: "Last name",
																	value: ninFields.lastName || "",
																	onChange: (e) => setNinFields((p) => ({
																		...p,
																		lastName: e.target.value
																	})),
																	className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm focus:border-[#0D5C2F] focus:outline-none"
																})] }),
																/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																	className: "block text-xs font-semibold text-slate-700 mb-1.5",
																	children: "Gender"
																}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
																	required: true,
																	value: ninFields.gender || "",
																	onChange: (e) => setNinFields((p) => ({
																		...p,
																		gender: e.target.value
																	})),
																	className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm focus:border-[#0D5C2F] focus:outline-none",
																	children: [
																		/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																			value: "",
																			children: "Select gender"
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																			value: "MALE",
																			children: "Male"
																		}),
																		/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																			value: "FEMALE",
																			children: "Female"
																		})
																	]
																})] }),
																/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																	className: "block text-xs font-semibold text-slate-700 mb-1.5",
																	children: "Date of Birth"
																}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																	type: "date",
																	required: true,
																	value: ninFields.dateOfBirth || "",
																	onChange: (e) => setNinFields((p) => ({
																		...p,
																		dateOfBirth: e.target.value
																	})),
																	className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm focus:border-[#0D5C2F] focus:outline-none"
																})] })
															] }),
															/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																className: "block text-xs font-semibold text-slate-700 mb-1.5",
																children: "Transaction PIN"
															}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "password",
																required: true,
																maxLength: 4,
																inputMode: "numeric",
																placeholder: "Enter 4-digit PIN",
																value: ninPin,
																onChange: (e) => setNinPin(e.target.value.replace(/\D/g, "")),
																className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm tracking-widest focus:border-[#0D5C2F] focus:outline-none focus:ring-2 focus:ring-[#0D5C2F]/15"
															})] })
														]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "space-y-2 pt-1",
														children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
															className: "flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer",
															children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "checkbox",
																checked: ninConsent,
																onChange: (e) => setNinConsent(e.target.checked),
																className: "mt-1 h-4 w-4 rounded border-slate-300 text-[#0D5C2F] focus:ring-[#0D5C2F]"
															}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																className: "font-medium",
																children: "I confirm that I have obtained authorization from the data owner."
															})]
														}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
															type: "button",
															onClick: () => setShowConsentModal(true),
															className: "text-xs font-semibold text-[#0D5C2F] underline hover:text-[#083D1F]",
															children: "View full consent text"
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "submit",
														disabled: submittingVerify || wallet.balanceKobo < activeSlipPrice,
														className: "px-6 py-3.5 rounded-xl bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-sm font-semibold text-white min-h-[48px]",
														children: submittingVerify ? "Please wait, verifying..." : wallet.balanceKobo < activeSlipPrice ? "Insufficient Balance — Fund Wallet" : `Verify NIN (${formatNaira(activeSlipPrice)})`
													}),
													feedback && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
														role: "status",
														className: `rounded-xl border px-4 py-3 text-xs font-medium leading-relaxed ${feedback.kind === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : feedback.kind === "warning" ? "bg-amber-50 border-amber-200 text-amber-950" : "bg-red-50 border-red-200 text-red-900"}`,
														children: feedback.text
													})
												]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-2xl bg-white border border-slate-200 overflow-hidden",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
												className: "font-display text-base font-bold text-[#083D1F]",
												children: "Recent NIN Verifications"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => {
													setSuccessHistoryFilter("NIN");
													setFailedHistoryFilter("NIN");
													setTab("history");
												},
												className: "px-3.5 py-1.5 rounded-lg bg-slate-600 hover:bg-slate-700 text-xs font-semibold text-white",
												children: "View All"
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "overflow-x-auto",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
												className: "w-full text-left border-collapse text-sm",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
													className: "bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4",
															children: "Slip Type"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4",
															children: "Status"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4 text-right",
															children: "Cost (₦)"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4 text-right",
															children: "Download"
														})
													]
												}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
													className: "divide-y divide-slate-100",
													children: ninRecent.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
														colSpan: 4,
														className: "py-8 text-center text-slate-500 text-xs",
														children: "No NIN verifications recorded yet."
													}) }) : ninRecent.map((row) => {
														const expired = isSlipExpired(row.retentionExpiresAt);
														return /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
															className: "hover:bg-[#F3F6F4]",
															children: [
																/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
																	className: "py-3 px-4 font-semibold text-[#083D1F] whitespace-nowrap",
																	children: [formatSlipLabel(row.slipType), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "block text-[11px] font-mono font-normal text-slate-500",
																		children: row.maskedIdentifier
																	})]
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																	className: "py-3 px-4",
																	children: /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: row.status })
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																	className: "py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap",
																	children: (row.amountChargedKobo / 100).toFixed(2)
																}),
																/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																	className: "py-3 px-4 text-right whitespace-nowrap",
																	children: row.status === "succeeded" && !expired ? /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																		className: "inline-flex items-center gap-1.5",
																		children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
																			type: "button",
																			disabled: downloadingSlipRef === row.reference,
																			onClick: () => downloadSlip(row.reference, "slip"),
																			className: "inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-white text-xs font-semibold",
																			children: [downloadingSlipRef === row.reference ? /* @__PURE__ */ import_jsx_runtime.jsx(LoaderCircle, { className: "w-3.5 h-3.5 animate-spin" }) : /* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3.5 h-3.5" }), "Slip PDF"]
																		}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																			type: "button",
																			onClick: () => openReceipt(row.reference),
																			className: "px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-[#0D5C2F] text-xs font-semibold text-[#083D1F]",
																			children: "View"
																		})]
																	}) : row.status === "succeeded" && expired ? /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
																		className: "inline-flex items-center gap-1 text-xs font-medium text-amber-700",
																		children: [/* @__PURE__ */ import_jsx_runtime.jsx(Clock, { className: "w-3.5 h-3.5" }), " Expired"]
																	}) : /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																		type: "button",
																		onClick: () => openReceipt(row.reference),
																		className: "text-xs font-medium text-slate-600 hover:underline",
																		children: "Details"
																	})
																})
															]
														}, row.reference);
													})
												})]
											})
										})]
									})
								]
							}),
							tab === "nin-validation" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-6",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: handleBack,
									className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), " Back to Dashboard"]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 space-y-6",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
											className: "font-display text-2xl font-bold text-[#083D1F]",
											children: "NIN Validation"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
											className: "mt-1 text-sm text-slate-600",
											children: "Validate an 11-digit NIN for record status, SIM linkage, vNIN, bank updates, or photo errors."
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-xl bg-blue-50 border border-blue-200 p-4 text-xs text-blue-950 leading-relaxed mb-4",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
												className: "font-semibold",
												children: "Processing time:"
											}), " Validation usually takes 24–48 hours."]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-xl bg-[#EEF6F1] border border-[#C6E0D0] p-4 flex flex-wrap items-center justify-between gap-3",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "text-xs font-medium text-[#083D1F]",
												children: "Service Cost"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "text-xs text-slate-600 mt-0.5",
												children: "Cost depends on the selected validation type."
											})] }), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "font-mono text-2xl font-bold text-[#0D5C2F] tabular-nums",
												children: formatNaira(selectedValidationPriceKobo)
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
											onSubmit: handleNinValidationSubmit,
											className: "space-y-5",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "space-y-2.5",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "text-xs font-semibold text-slate-700",
														children: "Select Validation Type"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
														className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5",
														children: VALIDATION_TYPES.map((vt) => {
															const active = validationType === vt;
															return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
																type: "button",
																onClick: () => setValidationType(vt),
																className: `px-4 py-3 rounded-xl text-left text-xs font-semibold border transition-colors min-h-[44px] ${active ? "bg-[#0D5C2F] text-white border-[#0D5C2F]" : "bg-white text-slate-800 border-slate-200 hover:border-[#0D5C2F]"}`,
																children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																	className: "block",
																	children: vt
																}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																	className: `mt-1 block text-[11px] font-bold ${active ? "text-emerald-100" : "text-[#0D5C2F]"}`,
																	children: formatNaira(validationService?.validationPricesJson?.[vt] ?? NIN_VALIDATION_PRICE_KOBO[vt] ?? validationService?.priceKobo ?? 99900)
																})]
															}, vt);
														})
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-xs font-semibold text-slate-700 mb-1.5",
														children: "NIN Number"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "text",
														required: true,
														maxLength: 11,
														inputMode: "numeric",
														placeholder: "Enter 11-digit NIN",
														value: valNin,
														onChange: (e) => setValNin(e.target.value.replace(/\D/g, "")),
														className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
													})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-xs font-semibold text-slate-700 mb-1.5",
														children: "Transaction PIN"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "password",
														required: true,
														maxLength: 4,
														inputMode: "numeric",
														placeholder: "Enter 4-digit PIN",
														value: valPin,
														onChange: (e) => setValPin(e.target.value.replace(/\D/g, "")),
														className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm tracking-widest focus:border-[#0D5C2F] focus:outline-none"
													})] })]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "space-y-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "checkbox",
															checked: valConsent,
															onChange: (e) => setValConsent(e.target.checked),
															className: "mt-1 h-4 w-4 rounded border-slate-300 text-[#0D5C2F] focus:ring-[#0D5C2F]"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "font-medium",
															children: "I confirm that I have obtained authorization from the data owner."
														})]
													}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => setShowConsentModal(true),
														className: "text-xs font-semibold text-[#0D5C2F] underline",
														children: "View full consent text"
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "submit",
													disabled: submittingVerify || wallet.balanceKobo < selectedValidationPriceKobo,
													className: "px-6 py-3.5 rounded-xl bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-sm font-semibold text-white min-h-[48px]",
													children: submittingVerify ? "Please wait, verifying..." : wallet.balanceKobo < selectedValidationPriceKobo ? "Insufficient Balance — Fund Wallet" : `Submit Validation (${formatNaira(selectedValidationPriceKobo)})`
												}),
												feedback && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
													role: "status",
													className: `rounded-xl border px-4 py-3 text-xs font-medium leading-relaxed ${feedback.kind === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : feedback.kind === "warning" ? "bg-amber-50 border-amber-200 text-amber-950" : "bg-red-50 border-red-200 text-red-900"}`,
													children: feedback.text
												})
											]
										})
									]
								})]
							}),
							tab === "nin-personalisation" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-6",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: handleBack,
										className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), " Back to Dashboard"]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 space-y-5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
												className: "font-display text-2xl font-bold text-[#083D1F]",
												children: "Personalization"
											}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
												className: "mt-1 text-sm text-slate-600",
												children: [
													"Use this feature to personalize or correct a Tracking ID when your NIN verification result displays “Invalid NIN”. Enter your Tracking ID below. Service Cost:",
													" ",
													/* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-mono font-bold text-[#083D1F] tabular-nums",
														children: formatNaira(personalisationService?.priceKobo ?? 23e3)
													})
												]
											})] }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "rounded-xl bg-blue-50 border border-blue-200 p-4 text-xs text-blue-950 leading-relaxed",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
													className: "font-semibold",
													children: "Processing time:"
												}), " Personalization requests are usually processed within 24 hours."]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-2.5 text-xs text-red-900 leading-relaxed",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-red-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
													className: "font-semibold",
													children: "No Refund Policy:"
												}), " NIN Personalization requests are non-refundable once submitted, including requests that fail or are rejected. Please confirm your Tracking ID before you submit."] })]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
												onSubmit: handlePersonalizationSubmit,
												className: "space-y-4",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
														children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
															className: "block text-xs font-semibold text-slate-700 mb-1.5",
															children: "Tracking ID"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "text",
															required: true,
															placeholder: "Enter Tracking ID",
															value: persTrackingId,
															onChange: (e) => setPersTrackingId(e.target.value),
															className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
														})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
															className: "block text-xs font-semibold text-slate-700 mb-1.5",
															children: "Transaction PIN"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "password",
															required: true,
															maxLength: 4,
															inputMode: "numeric",
															placeholder: "Enter 4-digit PIN",
															value: persPin,
															onChange: (e) => setPersPin(e.target.value.replace(/\D/g, "")),
															className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm tracking-widest focus:border-[#0D5C2F] focus:outline-none"
														})] })]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "checkbox",
															checked: persNoRefundAck,
															onChange: (e) => setPersNoRefundAck(e.target.checked),
															className: "mt-1 h-4 w-4 rounded border-slate-300 text-[#0D5C2F] focus:ring-[#0D5C2F]"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "I understand that this service is non-refundable, even if the request fails or is rejected." })]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "submit",
														disabled: submittingVerify || wallet.balanceKobo < (personalisationService?.priceKobo || 23e3),
														className: "px-6 py-3.5 rounded-xl bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-sm font-semibold text-white min-h-[48px]",
														children: submittingVerify ? "Please wait, verifying..." : wallet.balanceKobo < (personalisationService?.priceKobo || 23e3) ? "Insufficient Balance — Fund Wallet" : `Submit (${formatNaira(personalisationService?.priceKobo || 23e3)})`
													}),
													feedback && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
														role: "status",
														className: `rounded-xl border px-4 py-3 text-xs font-medium leading-relaxed ${feedback.kind === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : feedback.kind === "warning" ? "bg-amber-50 border-amber-200 text-amber-950" : "bg-red-50 border-red-200 text-red-900"}`,
														children: feedback.text
													})
												]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-2xl bg-white border border-slate-200 overflow-hidden",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "px-5 py-4 border-b border-slate-200 flex items-center justify-between",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
												className: "font-display text-base font-bold text-[#083D1F]",
												children: "Recent Personalization Requests"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => {
													setSuccessHistoryFilter("PERSONALISATION");
													setFailedHistoryFilter("PERSONALISATION");
													setTab("history");
												},
												className: "text-xs font-semibold text-[#0D5C2F] hover:underline",
												children: "View All"
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "overflow-x-auto",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
												className: "w-full text-left border-collapse text-sm",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
													className: "bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4",
															children: "Date & Time"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4",
															children: "Tracking ID"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4",
															children: "Status"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4 text-right",
															children: "Download"
														})
													]
												}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
													className: "divide-y divide-slate-100",
													children: persRecent.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
														colSpan: 4,
														className: "py-6 text-center text-xs text-slate-500",
														children: "No personalisation requests submitted yet."
													}) }) : persRecent.map((row) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
														className: "hover:bg-[#F3F6F4]",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "py-3 px-4 text-xs text-slate-600 whitespace-nowrap",
																children: formatDateTime(row.createdAt)
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "py-3 px-4 font-mono text-xs text-[#083D1F]",
																children: row.maskedIdentifier
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "py-3 px-4",
																children: /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: row.status })
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "py-3 px-4 text-right whitespace-nowrap",
																children: /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
																	type: "button",
																	disabled: downloadingSlipRef === row.reference,
																	onClick: () => downloadSlip(row.reference, row.status === "succeeded" ? "slip" : "receipt"),
																	className: "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0D5C2F] text-white text-xs font-semibold disabled:opacity-60",
																	children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3 h-3" }), " PDF"]
																})
															})
														]
													}, row.reference))
												})]
											})
										})]
									})
								]
							}),
							tab === "ipe-clearance" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-6",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: handleBack,
										className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), " Back to Dashboard"]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 space-y-5",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "font-display text-2xl font-bold text-[#083D1F]",
													children: "IPE Clearance"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1 text-sm text-slate-600",
													children: "Submit IPE Clearance using your Tracking ID method. Enter the required details and your transaction PIN."
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
													className: "mt-2 text-sm text-slate-700",
													children: [
														"Service Cost:",
														" ",
														/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "font-mono font-bold text-[#083D1F] tabular-nums",
															children: formatNaira(ipeService?.priceKobo ?? 49900)
														})
													]
												})
											] }),
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "w-4 h-4 shrink-0 mt-0.5 text-amber-700" }), /* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("strong", {
														className: "font-semibold",
														children: "Important:"
													}),
													" IPE Clearance fees are ",
													/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "non-refundable" }),
													" if the request fails or is rejected. Please confirm your Tracking ID is correct before submitting."
												] })]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
												onSubmit: handleIpeSubmit,
												className: "space-y-4",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
														className: "font-display text-base font-bold text-[#083D1F]",
														children: "Submit IPE Clearance"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "grid grid-cols-1 sm:grid-cols-2 gap-4",
														children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
															className: "block text-xs font-semibold text-slate-700 mb-1.5",
															children: "Tracking ID"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "text",
															required: true,
															placeholder: "Enter Tracking ID",
															value: ipeTrackingId,
															onChange: (e) => setIpeTrackingId(e.target.value),
															className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm focus:border-[#0D5C2F] focus:outline-none"
														})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
															className: "block text-xs font-semibold text-slate-700 mb-1.5",
															children: "Transaction PIN"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "password",
															required: true,
															maxLength: 4,
															inputMode: "numeric",
															placeholder: "Enter 4-digit PIN",
															value: ipePin,
															onChange: (e) => setIpePin(e.target.value.replace(/\D/g, "")),
															className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm tracking-widest focus:border-[#0D5C2F] focus:outline-none"
														})] })]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "checkbox",
															checked: ipeNoRefundAck,
															onChange: (e) => setIpeNoRefundAck(e.target.checked),
															className: "mt-1 h-4 w-4 rounded border-slate-300 text-[#0D5C2F] focus:ring-[#0D5C2F]"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "I understand that IPE Clearance fees are non-refundable if this request fails." })]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "submit",
														disabled: submittingVerify || wallet.balanceKobo < (ipeService?.priceKobo || 49900),
														className: "px-6 py-3.5 rounded-xl bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-sm font-semibold text-white min-h-[48px]",
														children: submittingVerify ? "Please wait, verifying..." : wallet.balanceKobo < (ipeService?.priceKobo || 49900) ? "Insufficient Balance — Fund Wallet" : `Submit (${formatNaira(ipeService?.priceKobo || 49900)})`
													}),
													feedback && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
														role: "status",
														className: `rounded-xl border px-4 py-3 text-xs font-medium leading-relaxed ${feedback.kind === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : feedback.kind === "warning" ? "bg-amber-50 border-amber-200 text-amber-950" : "bg-red-50 border-red-200 text-red-900"}`,
														children: feedback.text
													})
												]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-2xl bg-white border border-slate-200 overflow-hidden",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "px-5 py-4 border-b border-slate-200 flex items-center justify-between",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
												className: "font-display text-base font-bold text-[#083D1F]",
												children: "Recent IPE Clearance Requests"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => {
													setSuccessHistoryFilter("IPE");
													setFailedHistoryFilter("IPE");
													setTab("history");
												},
												className: "text-xs font-semibold text-[#0D5C2F] hover:underline",
												children: "View All"
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
											className: "overflow-x-auto",
											children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
												className: "w-full text-left border-collapse text-sm",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
													className: "bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#083D1F]",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4",
															children: "Date & Time"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4",
															children: "Tracking ID"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4",
															children: "Status"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-3 px-4 text-right",
															children: "Download"
														})
													]
												}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
													className: "divide-y divide-slate-100",
													children: ipeRecent.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
														colSpan: 4,
														className: "py-6 text-center text-xs text-slate-500",
														children: "No IPE Clearance requests submitted yet."
													}) }) : ipeRecent.map((row) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
														className: "hover:bg-[#F3F6F4]",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "py-3 px-4 text-xs text-slate-600 whitespace-nowrap",
																children: formatDateTime(row.createdAt)
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "py-3 px-4 font-mono text-xs text-[#083D1F]",
																children: row.maskedIdentifier
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "py-3 px-4",
																children: /* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: row.status })
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "py-3 px-4 text-right whitespace-nowrap",
																children: /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
																	type: "button",
																	disabled: downloadingSlipRef === row.reference,
																	onClick: () => downloadSlip(row.reference, row.status === "succeeded" ? "slip" : "receipt"),
																	className: "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0D5C2F] text-white text-xs font-semibold disabled:opacity-60",
																	children: [/* @__PURE__ */ import_jsx_runtime.jsx(Download, { className: "w-3 h-3" }), " PDF"]
																})
															})
														]
													}, row.reference))
												})]
											})
										})]
									})
								]
							}),
							tab === "nin-modification" && /* @__PURE__ */ import_jsx_runtime.jsx(NinModificationPanel, {
								initialMode: ninModInitialMode,
								walletBalanceKobo: wallet.balanceKobo,
								hasTransactionPin: Boolean(user.hasTransactionPin),
								ninVerifyPriceKobo: ninVerificationPriceKobo,
								initialPricesKobo: ninModService?.validationPricesJson,
								onRefreshWallet: async () => {
									await loadDashboard();
								},
								onGoToWallet: () => setTab("wallet"),
								onGoToAccountPin: () => setTab("account"),
								onGoToNinValidation: () => setTab("nin-validation"),
								onBack: handleBack
							}, ninModEntryKey),
							tab === "verify" && selectedService && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-6",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: handleBack,
									className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), " Back to Dashboard"]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("form", {
									onSubmit: handleGenericSubmit,
									className: `space-y-5 max-w-3xl ${selectedService.code.startsWith("bvn_") ? "rounded-2xl bg-[#F0F7F2] p-3 sm:p-5" : "rounded-2xl bg-white border border-slate-200 p-5 sm:p-7"}`,
									children: [selectedService.code === "bvn_modification" ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
											className: "rounded-2xl bg-white p-5 sm:p-6 shadow-sm space-y-3",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "font-display text-2xl font-bold text-[#0B5C2E]",
													children: "BVN Modification"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-sm leading-6 text-[#222222]",
													children: "Update your Bank Verification Number (BVN) information. Select the type of modification you need to perform and provide the required details."
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "rounded-xl border-l-4 border-[#0B5C2E] bg-[#F7FBF8] p-4",
													children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "text-xs font-bold tracking-wide text-[#666666]",
															children: "SERVICE COST"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "mt-1 text-2xl font-bold text-[#0B5C2E]",
															children: formatNaira(selectedService.priceKobo)
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "mt-1 text-xs leading-5 text-[#666666]",
															children: "Current Verify Plus service price. Enrollment-specific pricing will vary only when an official provider tariff is configured."
														})
													]
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
											className: "rounded-2xl bg-white p-5 sm:p-6 shadow-sm space-y-4",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
													className: "font-display text-lg font-bold text-[#0B5C2E]",
													children: "Select Modification Type"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "rounded-xl border border-[#D9D9D9] p-4 space-y-3",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-center gap-3",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "grid h-10 w-10 place-items-center rounded-full bg-[#E6F3EA] text-[#0B5C2E]",
															children: /* @__PURE__ */ import_jsx_runtime.jsx(FileText, { className: "h-5 w-5" })
														}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "text-sm font-semibold text-[#222222]",
															children: "Select the modification you want to perform"
														})]
													}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
														className: "grid grid-cols-1 gap-2",
														children: [
															"Update Name",
															"Update Phone Number",
															"Update Date of Birth",
															"Update Address",
															"Update Name & DOB",
															"Update Name & Phone"
														].map((type) => /* @__PURE__ */ import_jsx_runtime.jsx("button", {
															type: "button",
															"aria-pressed": bvnModificationType === type,
															onClick: () => {
																setBvnModificationType(type);
																setBvnEnrollmentType("");
															},
															className: `w-full rounded-full border px-4 py-3 text-left text-sm transition-colors ${bvnModificationType === type ? "border-[#0B5C2E] bg-[#E6F3EA] font-bold text-[#0B5C2E]" : "border-[#D9D9D9] bg-white text-[#333333] hover:border-[#0B5C2E]"}`,
															children: type
														}, type))
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "space-y-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-sm font-bold text-[#222222]",
														htmlFor: "bvn-enrollment-type",
														children: "Enrollment Type"
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("select", {
														id: "bvn-enrollment-type",
														required: true,
														value: bvnEnrollmentType,
														onChange: (e) => {
															const value = e.target.value;
															setBvnEnrollmentType(value);
															const matchingType = {
																"BVN Name Change": "Update Name",
																"BVN Phone Number Change": "Update Phone Number",
																"BVN Date of Birth Change": "Update Date of Birth",
																"BVN Address Update": "Update Address",
																"BVN Name & DOB Change": "Update Name & DOB",
																"BVN Name & Phone Change": "Update Name & Phone"
															};
															if (matchingType[value]) setBvnModificationType(matchingType[value]);
														},
														className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-sm text-[#222222] focus:border-l-4 focus:border-[#FFC107] focus:outline-none",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "",
																children: "Select Enrollment Type"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "BVN Name Change",
																children: "BVN Name Change"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "BVN Phone Number Change",
																children: "BVN Phone Number Change"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "BVN Date of Birth Change",
																children: "BVN Date of Birth Change"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "BVN Address Update",
																children: "BVN Address Update"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "BVN Name & DOB Change",
																children: "BVN Name & DOB Change"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("option", {
																value: "BVN Name & Phone Change",
																children: "BVN Name & Phone Change"
															})
														]
													})]
												})
											]
										}),
										bvnEnrollmentType && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
												className: "rounded-2xl bg-white p-5 sm:p-6 shadow-sm space-y-4",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-center justify-between gap-3",
														children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
															className: "flex items-center gap-3",
															children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																className: "grid h-10 w-10 place-items-center rounded-full bg-[#E6F3EA] text-[#0B5C2E]",
																children: /* @__PURE__ */ import_jsx_runtime.jsx(User, { className: "h-5 w-5" })
															}), /* @__PURE__ */ import_jsx_runtime.jsx("h3", {
																className: "font-display text-lg font-bold text-[#0B5C2E]",
																children: bvnEnrollmentType
															})]
														}), /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
															className: "shrink-0 rounded-full bg-[#E6F3EA] px-3 py-1.5 text-xs font-bold text-[#0B5C2E]",
															children: ["Cost: ", formatNaira(selectedService.priceKobo)]
														})]
													}),
													[
														"Update Name",
														"Update Name & DOB",
														"Update Name & Phone"
													].includes(bvnModificationType) && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "pt-2 text-xs font-bold tracking-wide text-[#666666]",
															children: "CURRENT DETAILS (optional)"
														}),
														[
															{
																name: "currentFirstName",
																label: "Current First Name"
															},
															{
																name: "currentMiddleName",
																label: "Current Middle Name"
															},
															{
																name: "currentSurname",
																label: "Current Surname"
															}
														].map((field) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
															className: "space-y-1.5",
															children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																className: "block text-sm font-semibold text-[#222222]",
																children: field.label
															}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																value: formFields[field.name] || "",
																onChange: (e) => setFormFields((prev) => ({
																	...prev,
																	[field.name]: e.target.value
																})),
																className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
															})]
														}, field.name)),
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "pt-2 text-xs font-bold tracking-wide text-[#666666]",
															children: "NEW DETAILS"
														}),
														[
															{
																name: "newFirstName",
																label: "New First Name"
															},
															{
																name: "newMiddleName",
																label: "New Middle Name"
															},
															{
																name: "newSurname",
																label: "New Surname"
															}
														].map((field) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
															className: "space-y-1.5",
															children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
																className: "block text-sm font-semibold text-[#222222]",
																children: [
																	field.label,
																	" ",
																	/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																		className: "text-red-600",
																		children: "*"
																	})
																]
															}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
																required: true,
																value: formFields[field.name] || "",
																onChange: (e) => setFormFields((prev) => ({
																	...prev,
																	[field.name]: e.target.value
																})),
																className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
															})]
														}, field.name))
													] }),
													["Update Phone Number", "Update Name & Phone"].includes(bvnModificationType) && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "pt-2 text-xs font-bold tracking-wide text-[#666666]",
															children: "CURRENT DETAILS (optional)"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("label", {
															className: "block text-sm font-semibold text-[#222222]",
															children: "Current Phone Number"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															value: formFields.currentPhone || "",
															onChange: (e) => setFormFields((prev) => ({
																...prev,
																currentPhone: e.target.value.replace(/\D/g, "").slice(0, 11)
															})),
															inputMode: "numeric",
															maxLength: 11,
															className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "pt-2 text-xs font-bold tracking-wide text-[#666666]",
															children: "NEW DETAILS"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
															className: "block text-sm font-semibold text-[#222222]",
															children: ["New Phone Number ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																className: "text-red-600",
																children: "*"
															})]
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															required: true,
															pattern: "\\d{11}",
															title: "Enter an 11-digit phone number",
															value: formFields.newPhone || "",
															onChange: (e) => setFormFields((prev) => ({
																...prev,
																newPhone: e.target.value.replace(/\D/g, "").slice(0, 11)
															})),
															inputMode: "numeric",
															maxLength: 11,
															placeholder: "Enter 11-digit phone",
															className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
														})
													] }),
													["Update Date of Birth", "Update Name & DOB"].includes(bvnModificationType) && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "pt-2 text-xs font-bold tracking-wide text-[#666666]",
															children: "CURRENT DETAILS (optional)"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("label", {
															className: "block text-sm font-semibold text-[#222222]",
															children: "Current Date of Birth"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "date",
															value: formFields.currentDateOfBirth || "",
															onChange: (e) => setFormFields((prev) => ({
																...prev,
																currentDateOfBirth: e.target.value
															})),
															className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "pt-2 text-xs font-bold tracking-wide text-[#666666]",
															children: "NEW DETAILS"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
															className: "block text-sm font-semibold text-[#222222]",
															children: ["New Date of Birth ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																className: "text-red-600",
																children: "*"
															})]
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															required: true,
															type: "date",
															value: formFields.newDateOfBirth || "",
															onChange: (e) => setFormFields((prev) => ({
																...prev,
																newDateOfBirth: e.target.value
															})),
															className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
														})
													] }),
													bvnModificationType === "Update Address" && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "pt-2 text-xs font-bold tracking-wide text-[#666666]",
															children: "CURRENT DETAILS (optional)"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("label", {
															className: "block text-sm font-semibold text-[#222222]",
															children: "Current Address"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("textarea", {
															value: formFields.currentAddress || "",
															onChange: (e) => setFormFields((prev) => ({
																...prev,
																currentAddress: e.target.value
															})),
															className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "pt-2 text-xs font-bold tracking-wide text-[#666666]",
															children: "NEW DETAILS"
														}),
														/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
															className: "block text-sm font-semibold text-[#222222]",
															children: ["New Address ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
																className: "text-red-600",
																children: "*"
															})]
														}),
														/* @__PURE__ */ import_jsx_runtime.jsx("textarea", {
															required: true,
															value: formFields.newAddress || "",
															onChange: (e) => setFormFields((prev) => ({
																...prev,
																newAddress: e.target.value
															})),
															className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
														})
													] })
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
												className: "rounded-2xl bg-white p-5 sm:p-6 shadow-sm space-y-4",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-center gap-3",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "grid h-10 w-10 place-items-center rounded-full bg-[#E6F3EA] text-[#0B5C2E]",
															children: /* @__PURE__ */ import_jsx_runtime.jsx(FileText, { className: "h-5 w-5" })
														}), /* @__PURE__ */ import_jsx_runtime.jsx("h3", {
															className: "font-display text-lg font-bold text-[#0B5C2E]",
															children: "BVN / Enrollment / NIN"
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "block text-sm font-semibold text-[#222222]",
														children: ["BVN Number ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "text-red-600",
															children: "*"
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("input", {
														required: true,
														pattern: "\\d{11}",
														title: "Enter an 11-digit BVN",
														inputMode: "numeric",
														maxLength: 11,
														placeholder: "Enter 11-digit BVN",
														value: formFields.bvn || "",
														onChange: (e) => setFormFields((prev) => ({
															...prev,
															bvn: e.target.value.replace(/\D/g, "").slice(0, 11)
														})),
														className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "block text-sm font-semibold text-[#222222]",
														children: ["NIN Number ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "text-red-600",
															children: "*"
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("input", {
														required: true,
														pattern: "\\d{11}",
														title: "Enter an 11-digit NIN",
														inputMode: "numeric",
														maxLength: 11,
														placeholder: "Enter 11-digit NIN",
														value: formFields.nin || "",
														onChange: (e) => setFormFields((prev) => ({
															...prev,
															nin: e.target.value.replace(/\D/g, "").slice(0, 11)
														})),
														className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
													})
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
												className: "rounded-2xl bg-white p-5 sm:p-6 shadow-sm space-y-4",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-center gap-3",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "grid h-10 w-10 place-items-center rounded-full bg-[#E6F3EA] text-[#0B5C2E]",
															children: /* @__PURE__ */ import_jsx_runtime.jsx(Lock, { className: "h-5 w-5" })
														}), /* @__PURE__ */ import_jsx_runtime.jsx("h3", {
															className: "font-display text-lg font-bold text-[#0B5C2E]",
															children: "Authorization"
														})]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-sm font-semibold text-[#222222]",
														children: "Transaction PIN"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "password",
														required: true,
														pattern: "\\d{4}",
														title: "Enter a 4-digit PIN",
														inputMode: "numeric",
														maxLength: 4,
														placeholder: "Enter 4-digit PIN",
														value: genericPin,
														onChange: (e) => setGenericPin(e.target.value.replace(/\D/g, "").slice(0, 4)),
														className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 font-mono text-base tracking-widest focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
														className: "flex flex-col items-center gap-2 text-center text-sm text-[#222222]",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
															type: "checkbox",
															required: true,
															checked: genericConsent,
															onChange: (e) => setGenericConsent(e.target.checked),
															className: "h-5 w-5 rounded border-slate-300 accent-[#0B5C2E]"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "I confirm that all information provided is accurate and that I have full consent from the BVN owner to perform this modification." })]
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => setShowConsentModal(true),
														className: "mx-auto block text-xs font-semibold text-[#0B5C2E] underline",
														children: "View full consent text"
													})
												]
											})
										] }),
										/* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "submit",
											disabled: !bvnEnrollmentType || submittingVerify || wallet.balanceKobo < selectedService.priceKobo,
											className: "w-full rounded-lg bg-[#0B5C2E] px-6 py-3.5 text-sm font-bold text-white disabled:opacity-60",
											children: submittingVerify ? "Please wait, verifying..." : wallet.balanceKobo < selectedService.priceKobo ? "Insufficient Balance — Fund Wallet" : "Submit Modification"
										})
									] }) : selectedService.code === "bvn_retrieval" ? /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
											className: "rounded-2xl bg-white p-5 sm:p-6 shadow-sm space-y-3",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "font-display text-2xl font-bold text-[#0B5C2E]",
													children: "BVN Retrieval"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "text-sm leading-6 text-[#222222]",
													children: "Retrieve BVN using first name, last name, and phone number. Enter the required details and your transaction PIN."
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
													className: "font-bold text-[#0B5C2E]",
													children: ["Service Cost: ", formatNaira(selectedService.priceKobo)]
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("section", {
											className: "rounded-2xl bg-white p-5 sm:p-6 shadow-sm space-y-4",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
													className: "font-display text-lg font-bold text-[#0B5C2E]",
													children: "Retrieve BVN"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "space-y-1.5",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-sm font-semibold text-[#222222]",
														children: "First Name"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														required: true,
														value: formFields.firstName || "",
														onChange: (e) => setFormFields((prev) => ({
															...prev,
															firstName: e.target.value
														})),
														className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "space-y-1.5",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-sm font-semibold text-[#222222]",
														children: "Last Name"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														required: true,
														value: formFields.lastName || "",
														onChange: (e) => setFormFields((prev) => ({
															...prev,
															lastName: e.target.value
														})),
														className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "space-y-1.5",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-sm font-semibold text-[#222222]",
														children: "Phone Number"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														required: true,
														pattern: "\\d{11}",
														title: "Enter an 11-digit phone number",
														inputMode: "numeric",
														maxLength: 11,
														placeholder: "Enter 11-digit phone",
														value: formFields.phone || "",
														onChange: (e) => setFormFields((prev) => ({
															...prev,
															phone: e.target.value.replace(/\D/g, "").slice(0, 11)
														})),
														className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 text-base focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "space-y-1.5",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-sm font-semibold text-[#222222]",
														children: "Transaction PIN"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "password",
														required: true,
														pattern: "\\d{4}",
														title: "Enter a 4-digit PIN",
														inputMode: "numeric",
														maxLength: 4,
														placeholder: "Enter 4-digit PIN",
														value: genericPin,
														onChange: (e) => setGenericPin(e.target.value.replace(/\D/g, "").slice(0, 4)),
														className: "w-full rounded-lg border border-[#D9D9D9] bg-white px-4 py-3.5 font-mono text-base tracking-widest focus:border-l-4 focus:border-[#FFC107] focus:outline-none"
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
													className: "flex items-start gap-2.5 text-sm text-[#222222]",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "checkbox",
														required: true,
														checked: genericConsent,
														onChange: (e) => setGenericConsent(e.target.checked),
														className: "mt-1 h-4 w-4 accent-[#0B5C2E]"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: "I confirm that I have obtained authorization from the BVN owner." })]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: () => setShowConsentModal(true),
													className: "text-xs font-semibold text-[#0B5C2E] underline",
													children: "View full consent text"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "submit",
											disabled: submittingVerify || wallet.balanceKobo < selectedService.priceKobo,
											className: "w-full rounded-lg bg-[#0B5C2E] px-6 py-3.5 text-sm font-bold text-white disabled:opacity-60",
											children: submittingVerify ? "Please wait, verifying..." : wallet.balanceKobo < selectedService.priceKobo ? "Insufficient Balance — Fund Wallet" : "Retrieve BVN"
										})
									] }) : /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "pb-4 border-b border-slate-200 flex items-start justify-between gap-4",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("p", {
													className: "text-xs font-medium text-slate-500",
													children: [selectedService.category, " Service"]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "mt-0.5 font-display text-2xl font-bold text-[#083D1F]",
													children: selectedService.name
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "mt-1 text-xs text-slate-600",
													children: selectedService.description
												})
											] }), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "font-mono text-xl font-bold text-[#0D5C2F] tabular-nums whitespace-nowrap",
												children: formatNaira(selectedService.priceKobo)
											})]
										}),
										selectedService.code === "bvn_verify" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "space-y-2.5",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
												className: "block text-xs font-semibold text-slate-700",
												children: "BVN Slip Type"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
												className: "grid grid-cols-1 sm:grid-cols-2 gap-3",
												children: [{
													id: "standard",
													label: "Standard Slip",
													note: "Clean standard BVN report layout."
												}, {
													id: "premium",
													label: "Premium Slip",
													note: "Enhanced layout with QR-style verification area."
												}].map((slip) => {
													const active = bvnSlip === slip.id;
													return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
														type: "button",
														"aria-pressed": active,
														onClick: () => setBvnSlip(slip.id),
														className: `rounded-xl border p-3 text-left transition-all space-y-2 ${active ? "border-[#0D5C2F] bg-[#EEF6F1] ring-2 ring-[#0D5C2F]/20" : "border-slate-200 bg-white hover:border-[#0D5C2F]/50"}`,
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx(SlipPreview, { kind: slip.id === "standard" ? "bvn-standard" : "bvn-premium" }),
															/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
																className: "flex items-center justify-between gap-2",
																children: [/* @__PURE__ */ import_jsx_runtime.jsx("span", {
																	className: "text-sm font-bold text-[#083D1F]",
																	children: slip.label
																}), active && /* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "h-4 w-4 text-[#0D5C2F]" })]
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("p", {
																className: "text-[11px] text-slate-600",
																children: slip.note
															})
														]
													}, slip.id);
												})
											})]
										}),
										selectedService.inputFieldsJson.map((field) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "block text-xs font-semibold text-slate-700 mb-1.5",
												children: [
													field.label,
													" ",
													field.required && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "text-red-600",
														children: "*"
													})
												]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsx("input", {
												type: field.type || "text",
												required: field.required,
												pattern: field.pattern,
												placeholder: field.placeholder,
												inputMode: field.name === "bvn" || field.name === "nin" ? "numeric" : void 0,
												maxLength: field.name === "bvn" || field.name === "nin" ? 11 : void 0,
												value: formFields[field.name] || "",
												onChange: (e) => setFormFields((prev) => ({
													...prev,
													[field.name]: field.name === "bvn" || field.name === "nin" ? e.target.value.replace(/\D/g, "").slice(0, 11) : e.target.value
												})),
												className: `w-full rounded-xl border border-slate-300 px-3.5 py-3 text-sm ${selectedService.code.startsWith("bvn_") ? "focus:border-[#FFC107]" : "focus:border-[#0D5C2F]"} focus:outline-none ${field.sensitive ? "font-mono tracking-wide" : ""}`
											}),
											field.helpText && /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "mt-1 text-xs text-slate-500",
												children: field.helpText
											})
										] }, field.name)),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
											className: "block text-xs font-semibold text-slate-700 mb-1.5",
											children: "Transaction PIN"
										}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
											type: "password",
											required: true,
											maxLength: 4,
											inputMode: "numeric",
											placeholder: "Enter 4-digit PIN",
											value: genericPin,
											onChange: (e) => setGenericPin(e.target.value.replace(/\D/g, "")),
											className: "w-full rounded-xl border border-slate-300 px-3.5 py-3 font-mono text-sm tracking-widest focus:border-[#0D5C2F] focus:outline-none"
										})] }),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "space-y-2",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("label", {
												className: "flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "checkbox",
													checked: genericConsent,
													onChange: (e) => setGenericConsent(e.target.checked),
													className: "mt-1 h-4 w-4 rounded border-slate-300 text-[#0D5C2F] focus:ring-[#0D5C2F]"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "font-medium",
													children: "I confirm that I have obtained authorization from the data owner."
												})]
											}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
												type: "button",
												onClick: () => setShowConsentModal(true),
												className: "text-xs font-semibold text-[#0D5C2F] underline",
												children: "View full consent text"
											})]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsx("button", {
											type: "submit",
											disabled: submittingVerify || wallet.balanceKobo < selectedService.priceKobo,
											className: "px-6 py-3.5 rounded-xl bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-sm font-semibold text-white min-h-[48px]",
											children: submittingVerify ? "Please wait, verifying..." : wallet.balanceKobo < selectedService.priceKobo ? "Insufficient Balance — Fund Wallet" : `Submit (${formatNaira(selectedService.priceKobo)})`
										})
									] }), feedback && /* @__PURE__ */ import_jsx_runtime.jsx("div", {
										role: "status",
										className: `rounded-xl border px-4 py-3 text-xs font-medium leading-relaxed ${feedback.kind === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-900" : feedback.kind === "warning" ? "bg-amber-50 border-amber-200 text-amber-950" : "bg-red-50 border-red-200 text-red-900"}`,
										children: feedback.text
									})]
								})]
							}),
							tab === "history" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-8",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: handleBack,
										className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "h-3.5 w-3.5" }), " Back"]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										role: "tablist",
										"aria-label": "Verification history status",
										className: "grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-100 p-1.5",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											role: "tab",
											"aria-selected": activeHistorySection === "successful",
											onClick: () => setActiveHistorySection("successful"),
											className: `flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition-colors ${activeHistorySection === "successful" ? "bg-white text-emerald-800 shadow-sm ring-1 ring-emerald-200" : "text-slate-600 hover:bg-white/70"}`,
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "h-4 w-4" }),
												"Successful",
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "rounded-full bg-emerald-100 px-2 py-0.5 text-xs tabular-nums text-emerald-800",
													children: history.filter((item) => item.status === "succeeded").length
												})
											]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
											type: "button",
											role: "tab",
											"aria-selected": activeHistorySection === "failed",
											onClick: () => setActiveHistorySection("failed"),
											className: `flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition-colors ${activeHistorySection === "failed" ? "bg-white text-red-700 shadow-sm ring-1 ring-red-200" : "text-slate-600 hover:bg-white/70"}`,
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx(TriangleAlert, { className: "h-4 w-4" }),
												"Failed",
												/* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "rounded-full bg-red-100 px-2 py-0.5 text-xs tabular-nums text-red-700",
													children: history.filter((item) => item.status === "failed").length
												})
											]
										})]
									}),
									renderHistorySection(activeHistorySection)
								]
							}),
							tab === "wallet" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-6",
								children: [
									/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
										type: "button",
										onClick: handleBack,
										className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
										children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), " Back"]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsx("div", {
										className: "grid grid-cols-1 gap-4",
										children: /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-2xl bg-[#0D5C2F] text-white p-5",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "text-xs text-emerald-100",
												children: "Available Balance"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "mt-2 font-mono text-2xl font-bold tabular-nums",
												children: formatNaira(wallet.balanceKobo)
											})]
										})
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm",
										children: [
											/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center gap-3",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx(CreditCard, { className: "w-5 h-5 text-[#0D5C2F] shrink-0" }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "font-display text-base font-bold text-[#083D1F]",
													children: "Fund Wallet"
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
													className: "mt-1 text-xs text-slate-600",
													children: [
														"Add money securely with Paystack. Minimum deposit: ₦500.",
														" ",
														gatewayKeyNeedsResave ? "Paystack setup needs attention before pending deposits can be credited." : gatewayMode === "sandbox_test" ? "Sandbox test mode is active — real NGN deposits turn on automatically once the admin saves a live Paystack Secret Key (sk_live_...)." : "Secure checkout and automatic payment verification are active."
													]
												})] })]
											}),
											gatewayKeyNeedsResave && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "mt-4 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-900",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "font-bold",
													children: "Paystack Key Needs Re-Saving to Credit Pending Deposits"
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
													className: "mt-1",
													children: [
														"Because ",
														/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "font-mono font-semibold",
															children: "ENCRYPTION_KEY"
														}),
														" is not set in ",
														/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "Settings → Secrets" }),
														", the saved Paystack Secret Key could not be read after the server restarted. Add ",
														/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "font-mono font-semibold",
															children: "ENCRYPTION_KEY"
														}),
														" and ",
														/* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "font-mono font-semibold",
															children: "PAYSTACK_SECRET_KEY"
														}),
														" in ",
														/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "Settings → Secrets" }),
														" (or re-save the key in Admin Console → API Management), then click ",
														/* @__PURE__ */ import_jsx_runtime.jsx("strong", { children: "Verify & Credit" }),
														" on your pending deposit below."
													]
												})]
											}),
											/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
												onSubmit: handleInitFunding,
												className: "mt-4 space-y-3",
												children: [
													/* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "number",
														min: 500,
														max: 5e6,
														step: 100,
														required: true,
														value: depositAmount,
														onChange: (e) => setDepositAmount(e.target.value),
														placeholder: "Enter amount (minimum ₦500)",
														className: "w-full rounded-xl border border-slate-300 px-4 py-3 font-mono text-lg font-semibold focus:border-[#0D5C2F] focus:outline-none"
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("div", {
														className: "grid grid-cols-4 gap-2",
														children: [
															500,
															1e3,
															2e3,
															5e3
														].map((amount) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
															type: "button",
															onClick: () => setDepositAmount(String(amount)),
															className: `rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${Number(depositAmount) === amount ? "border-[#0D5C2F] bg-[#EEF6F1] text-[#0D5C2F]" : "border-slate-200 bg-white text-slate-600 hover:border-[#0D5C2F]"}`,
															children: ["₦", amount.toLocaleString("en-NG")]
														}, amount))
													}),
													/* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "submit",
														disabled: fundingLoading,
														className: "w-full px-5 py-3 rounded-xl bg-[#0D5C2F] hover:bg-[#0A4B26] disabled:opacity-60 text-sm font-semibold text-white min-h-[48px]",
														children: fundingLoading ? "Initializing…" : gatewayMode === "live_configured" ? "Continue to Paystack" : "Start Test Deposit"
													})
												]
											}),
											pendingPaymentRef && (gatewayMode === "live_configured" || gatewayKeyNeedsResave) && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "mt-4 rounded-xl bg-[#EEF6F1] border border-[#C6E0D0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "text-xs text-[#083D1F]",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "font-semibold",
														children: "Paystack Deposit Pending Confirmation"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "mt-0.5 text-slate-700",
														children: "Complete payment on Paystack. Your transaction reference will appear in your Notification Bell only after payment is successfully confirmed."
													})]
												}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex flex-wrap gap-2 shrink-0",
													children: [isAllowedPaystackUrl(paystackCheckoutUrl) && /* @__PURE__ */ import_jsx_runtime.jsx("a", {
														href: paystackCheckoutUrl,
														rel: "noopener noreferrer",
														className: "inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0D5C2F] text-white text-xs font-semibold",
														children: "Continue to Paystack"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "button",
														onClick: () => handleVerifyPaystack(pendingPaymentRef),
														disabled: fundingLoading,
														className: "px-4 py-2 rounded-lg bg-[#083D1F] text-white text-xs font-semibold",
														children: "Verify Payment"
													})]
												})]
											}),
											pendingPaymentRef && gatewayMode === "sandbox_test" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "mt-4 rounded-xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "text-xs text-amber-900",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "font-semibold",
														children: "Sandbox Deposit Pending"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "mt-0.5",
														children: "The reference will be shown after the deposit is successfully confirmed."
													})]
												}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: () => handleConfirmSandboxPayment(pendingPaymentRef),
													disabled: fundingLoading,
													className: "px-4 py-2 rounded-lg bg-[#0D5C2F] text-white text-xs font-semibold whitespace-nowrap",
													children: "Confirm Sandbox Deposit"
												})]
											})
										]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 gap-4 sm:grid-cols-2",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-2xl bg-white border border-slate-200 p-5",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "text-xs text-slate-500",
												children: "Total Funding"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "mt-2 font-mono text-2xl font-bold text-[#0D5C2F] tabular-nums",
												children: formatNaira(wallet.totalFundedKobo)
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-2xl bg-white border border-slate-200 p-5",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "text-xs text-slate-500",
												children: "Total Verification Spent"
											}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
												className: "mt-2 font-mono text-2xl font-bold text-[#083D1F] tabular-nums",
												children: formatNaira(wallet.totalSpentKobo)
											})]
										})]
									}),
									/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
										className: "grid grid-cols-1 lg:grid-cols-2 gap-6",
										children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-2xl bg-white border border-slate-200 overflow-hidden",
											children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
												className: "px-5 py-4 border-b border-slate-200",
												children: /* @__PURE__ */ import_jsx_runtime.jsx("h3", {
													className: "font-display text-sm font-bold text-[#083D1F]",
													children: "Wallet Ledger"
												})
											}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
												className: "overflow-x-auto",
												children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
													className: "w-full text-left border-collapse text-xs",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
														className: "border-b border-slate-200 bg-slate-50 text-slate-600",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-2.5 px-4",
															children: "Reference / Description"
														}), /* @__PURE__ */ import_jsx_runtime.jsx("th", {
															className: "py-2.5 px-4 text-right",
															children: "Amount"
														})]
													}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
														className: "divide-y divide-slate-100",
														children: walletTx.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
															colSpan: 2,
															className: "py-6 px-4 text-center text-slate-500",
															children: "No ledger entries yet."
														}) }) : walletTx.map((tx) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
															className: "py-3 px-4",
															children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
																className: "font-semibold text-[#083D1F]",
																children: tx.description
															}), /* @__PURE__ */ import_jsx_runtime.jsxs("p", {
																className: "font-mono text-[11px] text-slate-500",
																children: [
																	tx.reference,
																	" · ",
																	formatDateTime(tx.createdAt)
																]
															})]
														}), /* @__PURE__ */ import_jsx_runtime.jsxs("td", {
															className: `py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${tx.type === "debit" ? "text-slate-900" : "text-[#0D5C2F]"}`,
															children: [tx.type === "debit" ? "−" : "+", formatNaira(tx.amountKobo)]
														})] }, tx.reference))
													})]
												})
											})]
										}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-2xl bg-white border border-slate-200 overflow-hidden",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("h3", {
													className: "font-display text-sm font-bold text-[#083D1F]",
													children: "Funding History"
												}), payments.some((p) => p.status === "pending" && p.gateway === "paystack") && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													disabled: fundingLoading,
													onClick: () => handleReconcilePendingPaystack(false),
													className: "text-xs font-semibold text-[#0D5C2F] hover:underline disabled:opacity-60",
													children: "Check Pending Deposits"
												})]
											}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
												className: "overflow-x-auto",
												children: /* @__PURE__ */ import_jsx_runtime.jsxs("table", {
													className: "w-full text-left border-collapse text-xs",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("thead", { children: /* @__PURE__ */ import_jsx_runtime.jsxs("tr", {
														className: "border-b border-slate-200 bg-slate-50 text-slate-600",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("th", {
																className: "py-2.5 px-4",
																children: "Reference"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("th", {
																className: "py-2.5 px-4",
																children: "Status"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("th", {
																className: "py-2.5 px-4 text-right",
																children: "Amount"
															})
														]
													}) }), /* @__PURE__ */ import_jsx_runtime.jsx("tbody", {
														className: "divide-y divide-slate-100",
														children: payments.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("tr", { children: /* @__PURE__ */ import_jsx_runtime.jsx("td", {
															colSpan: 3,
															className: "py-6 px-4 text-center text-slate-500",
															children: "No deposits initialized yet."
														}) }) : payments.map((pay) => /* @__PURE__ */ import_jsx_runtime.jsxs("tr", { children: [
															/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
																className: "py-3 px-4",
																children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
																	className: pay.status === "pending" ? "font-medium text-[#083D1F]" : "font-mono text-[#083D1F]",
																	children: pay.status === "pending" ? "Reference in Notification Bell" : pay.reference
																}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
																	className: "text-[11px] text-slate-500 capitalize",
																	children: pay.gateway
																})]
															}),
															/* @__PURE__ */ import_jsx_runtime.jsxs("td", {
																className: "py-3 px-4",
																children: [/* @__PURE__ */ import_jsx_runtime.jsx(StatusText, { status: pay.status }), pay.status === "pending" && pay.gateway === "paystack" && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																	type: "button",
																	disabled: fundingLoading,
																	onClick: () => handleVerifyPaystack(pay.reference),
																	className: "block mt-1 px-2.5 py-1 rounded-md bg-[#0D5C2F] text-white text-[11px] font-semibold hover:bg-[#0A4B26] disabled:opacity-60",
																	children: "Verify & Credit"
																})]
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("td", {
																className: "py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap",
																children: formatNaira(pay.amountKobo)
															})
														] }, pay.reference))
													})]
												})
											})]
										})]
									})
								]
							}),
							tab === "account" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-4",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: handleBack,
									className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), " Back"]
								}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
									className: "grid grid-cols-1 lg:grid-cols-2 gap-6",
									children: [
										/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
											onSubmit: handleSavePin,
											className: "rounded-2xl bg-white border border-slate-200 p-6 space-y-4",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex items-center justify-between gap-3",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
														className: "font-display text-base font-bold text-[#083D1F]",
														children: user.hasTransactionPin ? "Change Transaction PIN" : "Create 4-Digit Transaction PIN"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "text-xs text-slate-600 mt-0.5",
														children: "Required for every NIN, BVN, Validation, Personalization, and IPE Clearance request. Stored securely using scrypt hashing."
													})] }), /* @__PURE__ */ import_jsx_runtime.jsx(KeyRound, { className: "w-5 h-5 text-[#0D5C2F] shrink-0" })]
												}),
												user.hasTransactionPin && /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Current 4-Digit PIN (or use password below)"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "password",
													maxLength: 4,
													inputMode: "numeric",
													placeholder: "Current PIN",
													value: pinForm.currentPin,
													onChange: (e) => setPinForm((p) => ({
														...p,
														currentPin: e.target.value.replace(/\D/g, "")
													})),
													className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm tracking-widest"
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: user.hasTransactionPin ? "Account Password (if you forgot current PIN)" : "Confirm Account Password"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "password",
													required: !user.hasTransactionPin,
													placeholder: "Enter your account password",
													value: pinForm.currentPassword,
													onChange: (e) => setPinForm((p) => ({
														...p,
														currentPassword: e.target.value
													})),
													className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "grid grid-cols-2 gap-3",
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-xs font-semibold text-slate-700 mb-1",
														children: "New 4-Digit PIN"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "password",
														required: true,
														maxLength: 4,
														inputMode: "numeric",
														placeholder: "••••",
														value: pinForm.newPin,
														onChange: (e) => setPinForm((p) => ({
															...p,
															newPin: e.target.value.replace(/\D/g, "")
														})),
														className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm tracking-widest"
													})] }), /* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
														className: "block text-xs font-semibold text-slate-700 mb-1",
														children: "Confirm PIN"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "password",
														required: true,
														maxLength: 4,
														inputMode: "numeric",
														placeholder: "••••",
														value: pinForm.confirmPin,
														onChange: (e) => setPinForm((p) => ({
															...p,
															confirmPin: e.target.value.replace(/\D/g, "")
														})),
														className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm tracking-widest"
													})] })]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "submit",
													className: "px-5 py-2.5 rounded-xl bg-[#0D5C2F] hover:bg-[#0A4B26] text-white text-xs font-semibold min-h-[42px]",
													children: user.hasTransactionPin ? "Update Transaction PIN" : "Save Transaction PIN"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
											onSubmit: handleSaveProfile,
											className: "rounded-2xl bg-white border border-slate-200 p-6 space-y-4",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "font-display text-base font-bold text-[#083D1F]",
													children: "My Profile"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "flex items-center gap-4",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("div", {
														className: "h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-emerald-100 bg-emerald-50 flex items-center justify-center",
														children: profileForm.profilePictureDataUrl ? /* @__PURE__ */ import_jsx_runtime.jsx("img", {
															src: profileForm.profilePictureDataUrl,
															alt: "Profile picture preview",
															className: "h-full w-full object-cover"
														}) : /* @__PURE__ */ import_jsx_runtime.jsx(User, { className: "h-8 w-8 text-[#0D5C2F]" })
													}), /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "min-w-0 flex-1 space-y-2",
														children: [
															/* @__PURE__ */ import_jsx_runtime.jsx("label", {
																className: "block text-xs font-semibold text-slate-700",
																children: "Profile Picture"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("input", {
																type: "file",
																accept: "image/jpeg,image/png,image/webp",
																onChange: (e) => {
																	const file = e.target.files?.[0];
																	if (!file) return;
																	if (![
																		"image/jpeg",
																		"image/png",
																		"image/webp"
																	].includes(file.type) || file.size > 512e3) {
																		setFeedback({
																			kind: "error",
																			text: "Choose a JPG, PNG, or WebP image under 500 KB."
																		});
																		e.target.value = "";
																		return;
																	}
																	const reader = new FileReader();
																	reader.onload = () => {
																		if (typeof reader.result === "string") setProfileForm((p) => ({
																			...p,
																			profilePictureDataUrl: reader.result
																		}));
																	};
																	reader.onerror = () => setFeedback({
																		kind: "error",
																		text: "Could not read this image. Please try another file."
																	});
																	reader.readAsDataURL(file);
																},
																className: "block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#0D5C2F]"
															}),
															/* @__PURE__ */ import_jsx_runtime.jsx("p", {
																className: "text-[11px] text-slate-500",
																children: "JPG, PNG, or WebP · Maximum 500 KB"
															}),
															profileForm.profilePictureDataUrl && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
																type: "button",
																onClick: () => setProfileForm((p) => ({
																	...p,
																	profilePictureDataUrl: ""
																})),
																className: "text-xs font-semibold text-red-700 hover:underline",
																children: "Remove picture"
															})
														]
													})]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Full Name"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													required: true,
													value: profileForm.fullName,
													onChange: (e) => setProfileForm((p) => ({
														...p,
														fullName: e.target.value
													})),
													className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Phone Number"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "tel",
													value: profileForm.phone,
													onChange: (e) => setProfileForm((p) => ({
														...p,
														phone: e.target.value
													})),
													className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsxs("div", { children: [/* @__PURE__ */ import_jsx_runtime.jsx("label", {
													className: "block text-xs font-semibold text-slate-700 mb-1",
													children: "Business Name"
												}), /* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "text",
													value: profileForm.companyName,
													onChange: (e) => setProfileForm((p) => ({
														...p,
														companyName: e.target.value
													})),
													className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
												})] }),
												/* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "submit",
													className: "px-5 py-2.5 rounded-xl bg-[#083D1F] text-white text-xs font-semibold min-h-[42px]",
													children: "Save Profile"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "rounded-2xl bg-white border border-slate-200 p-6 space-y-3",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "flex items-center justify-between",
												children: [/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "font-display text-base font-bold text-[#083D1F]",
													children: "Email Verification"
												}), user.emailVerified ? /* @__PURE__ */ import_jsx_runtime.jsxs("span", {
													className: "inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C2F]",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx(CircleCheck, { className: "w-3.5 h-3.5" }), " Verified"]
												}) : /* @__PURE__ */ import_jsx_runtime.jsx("span", {
													className: "text-xs font-semibold text-amber-700",
													children: "Pending"
												})]
											}), !user.emailVerified && /* @__PURE__ */ import_jsx_runtime.jsxs(import_jsx_runtime.Fragment, { children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: handleRequestOtp,
													className: "text-xs font-semibold text-[#0D5C2F] hover:underline",
													children: "Send verification code & link"
												}),
												(previewOtp || previewVerifyUrl) && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													className: "text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 space-y-1.5",
													children: [previewOtp && /* @__PURE__ */ import_jsx_runtime.jsxs("p", { children: ["Preview code (SMTP not configured): ", /* @__PURE__ */ import_jsx_runtime.jsx("span", {
														className: "font-mono font-semibold",
														children: previewOtp
													})] }), previewVerifyUrl && /* @__PURE__ */ import_jsx_runtime.jsx("p", { children: /* @__PURE__ */ import_jsx_runtime.jsx("a", {
														href: previewVerifyUrl,
														target: "_blank",
														rel: "noopener noreferrer",
														className: "font-semibold text-[#0D5C2F] underline",
														children: "Click here to verify email directly"
													}) })]
												}),
												/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
													onSubmit: handleVerifyOtp,
													className: "flex gap-2",
													children: [/* @__PURE__ */ import_jsx_runtime.jsx("input", {
														type: "text",
														maxLength: 6,
														required: true,
														value: otpInput,
														onChange: (e) => setOtpInput(e.target.value),
														placeholder: "6-digit code",
														className: "flex-1 rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
													}), /* @__PURE__ */ import_jsx_runtime.jsx("button", {
														type: "submit",
														className: "px-4 py-2 rounded-xl bg-[#0D5C2F] text-white text-xs font-semibold",
														children: "Verify"
													})]
												})
											] })]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("form", {
											onSubmit: handleChangePassword,
											className: "rounded-2xl bg-white border border-slate-200 p-6 space-y-3",
											children: [
												/* @__PURE__ */ import_jsx_runtime.jsx("h2", {
													className: "font-display text-base font-bold text-[#083D1F]",
													children: "Change Password"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "password",
													required: true,
													placeholder: "Current password",
													value: pwForm.currentPassword,
													onChange: (e) => setPwForm((p) => ({
														...p,
														currentPassword: e.target.value
													})),
													className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("input", {
													type: "password",
													required: true,
													minLength: 8,
													placeholder: "New password (min 8 chars)",
													value: pwForm.newPassword,
													onChange: (e) => setPwForm((p) => ({
														...p,
														newPassword: e.target.value
													})),
													className: "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
												}),
												/* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "submit",
													className: "px-5 py-2.5 rounded-xl bg-[#083D1F] text-white text-xs font-semibold min-h-[42px]",
													children: "Update Password"
												})
											]
										}),
										/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
											className: "lg:col-span-2 rounded-2xl bg-white border border-slate-200 overflow-hidden",
											children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
												className: "px-5 py-4 border-b border-slate-200 flex items-center justify-between",
												children: [/* @__PURE__ */ import_jsx_runtime.jsxs("h2", {
													className: "font-display text-sm font-bold text-[#083D1F]",
													children: [
														"Notifications (",
														unreadCount,
														" unread)"
													]
												}), unreadCount > 0 && /* @__PURE__ */ import_jsx_runtime.jsx("button", {
													type: "button",
													onClick: handleMarkNotificationsRead,
													className: "text-xs font-semibold text-[#0D5C2F] hover:underline",
													children: "Mark all read"
												})]
											}), /* @__PURE__ */ import_jsx_runtime.jsx("div", {
												className: "divide-y divide-slate-100",
												children: bellNotifications.length === 0 ? /* @__PURE__ */ import_jsx_runtime.jsx("p", {
													className: "p-6 text-sm text-slate-500",
													children: "No deposit notifications or admin messages yet."
												}) : bellNotifications.map((n) => /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
													role: !n.isRead ? "button" : void 0,
													tabIndex: !n.isRead ? 0 : void 0,
													onClick: () => void handleCustomerNotificationClick(n),
													onKeyDown: (event) => {
														if (!n.isRead && (event.key === "Enter" || event.key === " ")) {
															event.preventDefault();
															handleCustomerNotificationClick(n);
														}
													},
													className: `px-5 py-3.5 ${n.isRead ? "bg-white" : "bg-[#EEF6F1]/60 cursor-pointer hover:bg-[#EEF6F1]"}`,
													children: [/* @__PURE__ */ import_jsx_runtime.jsxs("div", {
														className: "flex items-start justify-between gap-4",
														children: [/* @__PURE__ */ import_jsx_runtime.jsx("p", {
															className: "text-sm font-semibold text-[#083D1F]",
															children: n.title
														}), /* @__PURE__ */ import_jsx_runtime.jsx("span", {
															className: "text-xs text-slate-500 whitespace-nowrap",
															children: formatDateTime(n.createdAt)
														})]
													}), /* @__PURE__ */ import_jsx_runtime.jsx("p", {
														className: "mt-0.5 text-xs text-slate-600",
														children: n.message
													})]
												}, n.id))
											})]
										})
									]
								})]
							}),
							tab === "developer-api" && /* @__PURE__ */ import_jsx_runtime.jsxs("div", {
								className: "space-y-4",
								children: [/* @__PURE__ */ import_jsx_runtime.jsxs("button", {
									type: "button",
									onClick: handleBack,
									className: "inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C2F] hover:underline",
									children: [/* @__PURE__ */ import_jsx_runtime.jsx(ArrowLeft, { className: "w-3.5 h-3.5" }), " Back"]
								}), /* @__PURE__ */ import_jsx_runtime.jsx(DeveloperApiPanel, {})]
							})
						]
					}),
					/* @__PURE__ */ import_jsx_runtime.jsx("nav", {
						className: "lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 grid grid-cols-5 h-16",
						children: [
							{
								id: "overview",
								label: "Home",
								icon: /* @__PURE__ */ import_jsx_runtime.jsx(LayoutDashboard, { className: "w-5 h-5" })
							},
							{
								id: "megadata4u",
								label: "VTU",
								icon: /* @__PURE__ */ import_jsx_runtime.jsx(Smartphone, { className: "w-5 h-5" })
							},
							{
								id: "nin-verify",
								label: "Verify",
								icon: /* @__PURE__ */ import_jsx_runtime.jsx(IdCard, { className: "w-5 h-5" })
							},
							{
								id: "wallet",
								label: "Wallet",
								icon: /* @__PURE__ */ import_jsx_runtime.jsx(Wallet, { className: "w-5 h-5" })
							},
							{
								id: "account",
								label: "Account",
								icon: /* @__PURE__ */ import_jsx_runtime.jsx(User, { className: "w-5 h-5" })
							}
						].map((item) => {
							const active = tab === item.id;
							return /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
								type: "button",
								onClick: () => setTab(item.id),
								className: `flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? "text-[#0D5C2F]" : "text-slate-500"}`,
								children: [item.icon, /* @__PURE__ */ import_jsx_runtime.jsx("span", { children: item.label })]
							}, item.id);
						})
					})
				]
			}),
			activeReceipt && /* @__PURE__ */ import_jsx_runtime.jsx(ReceiptModal, {
				receipt: activeReceipt,
				onClose: () => setActiveReceipt(null)
			}),
			showConsentModal && /* @__PURE__ */ import_jsx_runtime.jsx(ConsentNoticeModal, { onClose: () => setShowConsentModal(false) })
		]
	});
};
var ServiceTile = ({ icon, imageSrc, imageAlt, imageVariant = "icon", label, sub, onClick }) => /* @__PURE__ */ import_jsx_runtime.jsxs("button", {
	type: "button",
	onClick,
	className: "group rounded-xl bg-[#F3F6F4] hover:bg-[#EEF6F1] border border-slate-200 hover:border-[#0D5C2F] p-2.5 sm:p-3 flex flex-col items-center justify-center text-center gap-1.5 transition-colors min-h-[100px] sm:min-h-[108px]",
	children: [
		imageSrc ? /* @__PURE__ */ import_jsx_runtime.jsx("span", {
			className: `bg-white border border-slate-200 group-hover:border-[#0D5C2F] flex items-center justify-center overflow-hidden shadow-xs transition-colors ${imageVariant === "card" ? "w-16 h-11 sm:w-[72px] sm:h-12 rounded-lg p-0.5" : "w-11 h-11 sm:w-12 sm:h-12 rounded-xl p-1"}`,
			children: /* @__PURE__ */ import_jsx_runtime.jsx("img", {
				src: imageSrc,
				alt: imageAlt || label,
				className: "w-full h-full object-contain",
				loading: "lazy"
			})
		}) : /* @__PURE__ */ import_jsx_runtime.jsx("span", {
			className: "w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white border border-slate-200 group-hover:border-[#0D5C2F] flex items-center justify-center text-[#0D5C2F] transition-colors",
			children: icon
		}),
		/* @__PURE__ */ import_jsx_runtime.jsx("span", {
			className: "font-display text-[11px] sm:text-xs font-semibold text-[#083D1F] leading-tight line-clamp-2",
			children: label
		}),
		sub && /* @__PURE__ */ import_jsx_runtime.jsx("span", {
			className: "text-[10px] text-slate-500 font-medium leading-tight line-clamp-1",
			children: sub
		})
	]
});
export { CustomerPortal };
