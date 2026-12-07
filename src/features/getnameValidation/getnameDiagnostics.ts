/**
 * The getname test of the public validation page (/validar-getname#<token>).
 *
 * The getname usually lives inside the hospital's network, so the only place
 * that can tell whether the names will show up is the browser of someone
 * there. This runs the same kind of request the app makes (hospital.js) and,
 * when it fails, narrows down why: a browser hands every network failure to
 * JavaScript as the same opaque error, so the cause is inferred from what is
 * around it - the page and target protocols, the browser's local network
 * permission, a second request that ignores CORS, and whether the failure was
 * a timeout.
 *
 * The permission comes first. While the browser has not been told whether
 * this site may call the local network, a getname that does not answer and a
 * request the browser is holding look the same from here, so nothing is
 * concluded about the network before the permission has an answer.
 *
 * Nothing here reads a patient's name: the lookup step asks for an id that
 * does not exist and only looks at the status code.
 */

export type CheckStatus = "passed" | "failed" | "warning" | "skipped";

export type CheckId =
  | "config"
  | "environment"
  | "manual"
  | "permission"
  | "reachability"
  | "health"
  | "database"
  | "auth_config"
  | "lookup"
  | "lookup_multiple";

export interface ICheck {
  id: CheckId;
  status: CheckStatus;
  code?: string;
  httpStatus?: number;
  durationMs?: number;
  detail?: string;
}

export interface IValidationPlan {
  valid: boolean;
  reason?: "expired" | "exhausted" | null;
  schema?: string;
  expiresAt?: string;
  getnameType?: string;
  // browser: the app calls the getname from the browser; backend: the names
  // come through the NoHarm backend; unconfigured: there is no url to call
  mode?: "browser" | "backend" | "unconfigured";
  baseUrl?: string | null;
  nameUrl?: string | null;
  // the url the lists of patients use (one request for many ids)
  multipleNameUrl?: string | null;
  // token: with a getname token; open: without one; skip: not tested
  lookup?: "token" | "open" | "skip";
  // the app authenticates with headers of its own (never handed to this page)
  customHeaders?: boolean;
  runs?: number;
  maxRuns?: number;
}

export type AddressSpace = "private" | "loopback" | "public" | "hostname";

/**
 * What the person saw when the getname was opened in a tab of its own. A
 * failed connection reaches JavaScript with no reason attached - DNS, a
 * refused connection and a certificate the computer does not trust are the
 * same error here - but the browser shows the reason on its own error page.
 */
export type Observation =
  | "saw_getname_page"
  | "saw_security_warning"
  | "saw_refused"
  | "saw_not_found"
  | "saw_timeout";

export interface IEnvironment {
  userAgent: string;
  // readable name and version of the browser and of the operating system
  browser?: string;
  platform?: string;
  pageOrigin: string;
  online: boolean;
  secureContext: boolean;
  targetAddressSpace?: AddressSpace;
  permissions?: Record<string, string>;
  getnameVersion?: string;
  language: string;
}

export interface IReceipt {
  status: "passed" | "failed" | "not_applicable";
  diagnosis: string;
  checks: ICheck[];
  environment: IEnvironment;
}

export interface IRunOptions {
  // getname token for the lookup step (plan.lookup === "token")
  getAuthToken: () => Promise<string>;
  // called whenever a step starts or ends, with every step so far
  onProgress?: (checks: ICheck[], running: CheckId | null) => void;
  // the local network permission has no answer yet: the test waits for it, and
  // the browser is asking (or about to ask) the person
  onPermissionPrompt?: () => void;
  // what the person saw in the getname's own tab, after a run that could not
  // connect: it goes in the receipt and names the cause if this run fails too
  observation?: Observation;
  // the person said the browser asks nothing: an unanswered permission is not
  // waited for, and the network is tested with what there is
  skipPermissionWait?: boolean;
  timeoutMs?: number;
}

// An id no patient has: the lookup step must never bring a name back.
const LOOKUP_ID = "0";
const ID_FLAG = "{idPatient}";
const DEFAULT_TIMEOUT = 10000;
// How long the person has to answer the browser's permission prompt before
// the run ends with the permission still unanswered.
const PROMPT_TIMEOUT = 30000;
// How often the permission is read while its answer is awaited.
const PERMISSION_POLL = 300;
// How long the getname has to answer by itself before the browser is made to
// ask for the permission (see PERMISSION_PROBE_URL).
const PROBE_DELAY = 3000;
// Chrome asked for "local-network-access" at first and later split it in two:
// "local-network" (private addresses) and "loopback-network" (this computer).
const LEGACY_PERMISSION = "local-network-access";
const PERMISSION_NAMES = [LEGACY_PERMISSION, "local-network", "loopback-network"];
// The permission that gates a request to each kind of address. A name hides
// its address until DNS answers: a getname is never this computer itself, so
// a name is taken for a private address; a public address needs none.
const PERMISSION_BY_SPACE: Record<AddressSpace, string | null> = {
  private: "local-network",
  loopback: "loopback-network",
  hostname: "local-network",
  public: null,
};
// A name no computer has. A ".local" name is of the local network before it
// is even looked up, so a request for it makes the browser ask for the local
// network permission whatever the getname does - and reaches nothing. Seen in
// Chrome 158: for a getname with a name the browser only asks once a
// connection to it is open, so one that does not answer never brings the
// prompt up by itself. https, so that the page's own protocol is no obstacle.
const PERMISSION_PROBE_URL = "https://noharm-permission-check.local/";
const MAX_DETAIL = 300;

/**
 * Where a host lives, as far as its text tells: a literal ip is classified, a
 * name is "hostname" (it may resolve to a private ip - only DNS knows).
 */
export const addressSpaceOf = (hostname: string): AddressSpace => {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");

  // an ipv4 address written as ipv6 (::ffff:192.168.0.10, which the browser
  // normalises to ::ffff:c0a8:a) lives where the ipv4 one does
  const mapped = host.match(/^::ffff:(?:(\d{1,3}(?:\.\d{1,3}){3})|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/);
  if (mapped) {
    if (mapped[1]) return addressSpaceOf(mapped[1]);

    const [high, low] = [parseInt(mapped[2], 16), parseInt(mapped[3], 16)];
    return addressSpaceOf(
      [high >> 8, high & 255, low >> 8, low & 255].join("."),
    );
  }

  if (host === "localhost" || host.endsWith(".localhost") || host === "::1") {
    return "loopback";
  }

  if (host.endsWith(".local")) {
    return "private";
  }

  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];

    if (a === 127) return "loopback";
    if (
      a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return "private";
    }

    return "public";
  }

  if (host.includes(":")) {
    // unique local (fc00::/7) and link-local (fe80::/10)
    return /^f[cd]/.test(host) || /^fe[89ab]/.test(host) ? "private" : "public";
  }

  return "hostname";
};

/**
 * A https page calling a http getname: browsers block it as mixed content.
 * Loopback is exempt everywhere, so it is left out.
 */
export const isMixedContent = (
  pageProtocol: string,
  target: URL,
  space: AddressSpace,
): boolean =>
  pageProtocol === "https:" &&
  target.protocol === "http:" &&
  space !== "loopback";

const UA_BROWSERS: [RegExp, string][] = [
  // order matters: Edge and Opera also say "Chrome", Chrome also says "Safari"
  [/Edg(?:e|A|iOS)?\/([\d.]+)/, "Microsoft Edge"],
  [/OPR\/([\d.]+)/, "Opera"],
  [/Firefox\/([\d.]+)/, "Firefox"],
  [/(?:Chrome|CriOS)\/([\d.]+)/, "Chrome"],
  [/Version\/([\d.]+).*Safari/, "Safari"],
];

const UA_PLATFORMS: [RegExp, string][] = [
  [/Windows NT 10/, "Windows 10/11"],
  [/Windows NT/, "Windows"],
  [/Android ([\d.]+)/, "Android"],
  [/(?:iPhone|iPad).*OS ([\d_]+)/, "iOS"],
  [/Mac OS X ([\d_.]+)/, "macOS"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

const fromUserAgent = (userAgent: string, table: [RegExp, string][]) => {
  for (const [pattern, name] of table) {
    const match = userAgent.match(pattern);

    if (match) {
      return [name, match[1]?.replace(/_/g, ".")].filter(Boolean).join(" ");
    }
  }

  return undefined;
};

/**
 * The browser and the operating system in words someone can read on a ticket
 * ("Google Chrome 142.0.7444.60", "Windows 11"). Chromium browsers say it
 * themselves (User-Agent Client Hints); the others are read off the user
 * agent, which is sent along as it is anyway.
 */
export const describeBrowser = async (): Promise<
  Pick<IEnvironment, "browser" | "platform">
> => {
  const userAgent = navigator.userAgent;
  let browser = fromUserAgent(userAgent, UA_BROWSERS);
  let platform = fromUserAgent(userAgent, UA_PLATFORMS);
  const hints = (navigator as any).userAgentData;

  if (hints?.getHighEntropyValues) {
    try {
      const values = await hints.getHighEntropyValues([
        "fullVersionList",
        "platformVersion",
      ]);
      // the list carries a decoy ("Not A Brand") and the engine next to the
      // product: the product is the one that is neither
      const brands: { brand: string; version: string }[] = (
        values.fullVersionList ?? []
      ).filter((item: { brand: string }) => !/not.?a.?brand/i.test(item.brand));
      const product =
        brands.find((item) => item.brand !== "Chromium") ?? brands[0];

      if (product) {
        browser = `${product.brand} ${product.version}`;
      }

      if (values.platform === "Windows") {
        // Windows 11 reports a platform version of 13 or more
        const major = parseInt(values.platformVersion ?? "", 10);
        platform = major >= 13 ? "Windows 11" : major > 0 ? "Windows 10" : "Windows";
      } else if (values.platform) {
        platform = [values.platform, values.platformVersion]
          .filter(Boolean)
          .join(" ");
      }
    } catch {
      // the user agent already answered
    }
  }

  return { browser: browser?.slice(0, 80), platform: platform?.slice(0, 80) };
};

/** State of each local network permission this browser knows about. */
export const queryPermissions = async (): Promise<Record<string, string>> => {
  const states: Record<string, string> = {};

  if (!navigator.permissions?.query) {
    return states;
  }

  await Promise.all(
    PERMISSION_NAMES.map(async (name) => {
      try {
        const result = await navigator.permissions.query({
          name: name as PermissionName,
        });
        states[name] = result.state;
      } catch {
        // a name this browser does not have: nothing to report
      }
    }),
  );

  return states;
};

/**
 * State of the permission that gates a request to this kind of address:
 * undefined when none does, or when this browser does not have it. The old
 * name stands for both of the new ones (it reads "granted" as soon as one of
 * them is), so it answers only where the new name does not exist.
 */
export const permissionStateOf = (
  permissions: Record<string, string>,
  space: AddressSpace,
): string | undefined => {
  const name = PERMISSION_BY_SPACE[space];

  return name ? (permissions[name] ?? permissions[LEGACY_PERMISSION]) : undefined;
};

interface IAttempt {
  response?: Response;
  // the parsed body, when it was asked for and is JSON
  body?: any;
  timedOut: boolean;
  durationMs: number;
}

/**
 * One request with a deadline; never throws. With `readJson` the body is read
 * under the same deadline: a server that sends its headers and then stalls
 * must not hold the test forever. `cancel` gives the request up before the
 * deadline (which is not a timeout).
 */
const attempt = async (
  url: string,
  init: RequestInit,
  timeoutMs: number,
  readJson = false,
  cancel?: AbortSignal,
): Promise<IAttempt> => {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const giveUp = () => controller.abort();
  const start = performance.now();

  if (cancel?.aborted) {
    giveUp();
  }
  cancel?.addEventListener("abort", giveUp);

  try {
    const response = await fetch(url, {
      cache: "no-store",
      ...init,
      signal: controller.signal,
    });

    const durationMs = Math.round(performance.now() - start);
    let body = null;

    if (readJson) {
      try {
        body = await response.json();
      } catch {
        // the deadline passed while the body was coming: that is silence, the
        // same as no answer at all, not "an answer that is not JSON"
        if (timedOut) {
          return { timedOut, durationMs: Math.round(performance.now() - start) };
        }
        body = null;
      }
    }

    return { response, body, timedOut: false, durationMs };
  } catch {
    return { timedOut, durationMs: Math.round(performance.now() - start) };
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener("abort", giveUp);
  }
};

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Gets an answer for a permission the browser has not been given or refused
 * yet, before anything is said about the network. The browser asks the person
 * when a request needs the permission, so the request to the getname is made
 * and held for as long as the person may take to answer. When the getname
 * does not answer by itself, a request that needs the same permission and
 * depends on no server makes the browser ask anyway.
 *
 * Ends with the getname's answer (no permission stood in the way), with the
 * permission granted or denied (the caller tests the getname from scratch:
 * the time spent on the prompt is not the getname's) or, at the deadline,
 * with the permission still unanswered.
 */
const settlePermission = async (
  healthUrl: string,
  space: AddressSpace,
): Promise<{ health?: IAttempt; permissions: Record<string, string> }> => {
  const stop = new AbortController();
  let health: IAttempt | undefined;
  let waiting = true;
  let probed = false;
  let expired = false;

  // the probe asks for the permission of the local network: this computer's
  // own (loopback) is another one, which only the getname itself asks for
  const probe = () => {
    if (probed || stop.signal.aborted || space === "loopback") return;

    probed = true;
    void attempt(
      PERMISSION_PROBE_URL,
      { mode: "no-cors" },
      PROMPT_TIMEOUT,
      false,
      stop.signal,
    );
  };

  const first = attempt(
    healthUrl,
    { mode: "cors" },
    PROMPT_TIMEOUT,
    true,
    stop.signal,
  ).then((answer) => {
    waiting = false;

    if (answer.response) {
      health = answer;
    } else {
      // no connection, or a prompt closed without an answer: ask (again)
      probe();
    }
  });
  // a getname that is there answers long before this, unless the browser is
  // holding the request behind its prompt - which the probe then joins
  const probeTimer = setTimeout(probe, PROBE_DELAY);
  const deadline = setTimeout(() => {
    expired = true;
  }, PROMPT_TIMEOUT);

  try {
    for (;;) {
      await (waiting
        ? Promise.race([first, sleep(PERMISSION_POLL)])
        : sleep(PERMISSION_POLL));
      const permissions = await queryPermissions();

      if (
        health ||
        permissionStateOf(permissions, space) !== "prompt" ||
        expired
      ) {
        return { health, permissions };
      }
    }
  } finally {
    clearTimeout(probeTimer);
    clearTimeout(deadline);
    stop.abort();
  }
};

const clip = (text: string) => text.slice(0, MAX_DETAIL);

/** Verdict of a run: the first step that failed names the diagnosis. */
const DIAGNOSIS_BY_CODE: Record<string, string> = {
  not_configured: "not_configured",
  mixed_content: "mixed_content",
  local_network_denied: "local_network_denied",
  permission_pending: "permission_pending",
  timeout: "unreachable_timeout",
  unreachable: "unreachable",
  cors: "cors",
  preflight_blocked: "cors",
  http_error: "http_error",
  not_healthy: "http_error",
  request_failed: "http_error",
  unhealthy: "unhealthy_database",
  database_timeout: "unhealthy_database",
  lookup_timeout: "lookup_error",
  auth_required_by_getname: "auth_mismatch",
  auth_disabled_on_getname: "auth_mismatch",
  unauthorized: "auth_mismatch",
  token_refused: "auth_secret_mismatch",
  token_unavailable: "lookup_error",
  lookup_error: "lookup_error",
};

/** The cause of a connection that failed, by what the person saw in the tab. */
const DIAGNOSIS_BY_OBSERVATION: Record<Observation, string> = {
  // the tab opens it and the page cannot call it: the browser is in the way
  saw_getname_page: "blocked_by_browser",
  saw_security_warning: "certificate",
  saw_refused: "connection_refused",
  saw_not_found: "dns",
  saw_timeout: "unreachable_timeout",
};

export const diagnose = (
  checks: ICheck[],
): Pick<IReceipt, "status" | "diagnosis"> => {
  const failed = checks.find((check) => check.status === "failed");
  const observation = checks.find((check) => check.id === "manual")?.code as
    | Observation
    | undefined;

  if (failed) {
    const diagnosis = DIAGNOSIS_BY_CODE[failed.code ?? ""] ?? "http_error";

    return {
      status: "failed",
      diagnosis:
        diagnosis === "unreachable" && observation
          ? (DIAGNOSIS_BY_OBSERVATION[observation] ?? diagnosis)
          : diagnosis,
    };
  }

  // it works now, after the person went past the browser's security warning:
  // only on this computer, so it is not the same as "ok"
  if (observation === "saw_security_warning") {
    return { status: "passed", diagnosis: "certificate_accepted" };
  }

  if (checks.some((check) => check.code === "resolved_by_backend")) {
    return { status: "not_applicable", diagnosis: "not_applicable" };
  }

  if (checks.some((check) => check.code === "legacy_version")) {
    return { status: "passed", diagnosis: "legacy_version" };
  }

  return { status: "passed", diagnosis: "ok" };
};

/** The getname root a browser can call, when the plan has one. */
const parseBaseUrl = (plan: IValidationPlan): URL | null => {
  if (plan.mode !== "browser" || !plan.baseUrl) {
    return null;
  }

  try {
    // "health" is resolved against this: without the slash at the end the last
    // segment of a path prefix would be dropped (/getname -> /health)
    const base = new URL(
      plan.baseUrl.endsWith("/") ? plan.baseUrl : `${plan.baseUrl}/`,
    );

    // the address is also offered as a link to open: nothing but http(s)
    return base.protocol === "http:" || base.protocol === "https:" ? base : null;
  } catch {
    return null;
  }
};

/**
 * Runs the test a plan asks for and returns its receipt. Never throws: a step
 * that cannot run is a failed or skipped step of the receipt.
 */
export const runGetnameValidation = async (
  plan: IValidationPlan,
  options: IRunOptions,
): Promise<IReceipt> => {
  const checks: ICheck[] = [];
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT;
  const environment: IEnvironment = {
    userAgent: navigator.userAgent.slice(0, 400),
    pageOrigin: window.location.origin,
    online: navigator.onLine,
    secureContext: window.isSecureContext,
    language: navigator.language,
  };

  Object.assign(environment, await describeBrowser());

  const progress = (running: CheckId | null) =>
    options.onProgress?.([...checks], running);
  const add = (check: ICheck) => {
    checks.push(check);
    progress(null);
  };
  const finish = (): IReceipt => {
    progress(null);
    return { ...diagnose(checks), checks, environment };
  };

  // --- config: is there anything for a browser to test? ---------------------
  if (plan.mode === "backend") {
    add({ id: "config", status: "skipped", code: "resolved_by_backend" });
    return finish();
  }

  const base = parseBaseUrl(plan);

  if (!base) {
    add({ id: "config", status: "failed", code: "not_configured" });
    return finish();
  }

  add({ id: "config", status: "passed", detail: base.origin });

  // --- environment: what the page and the address say before any request ---
  progress("environment");
  const space = addressSpaceOf(base.hostname);
  const mixedContent = isMixedContent(window.location.protocol, base, space);
  let permissions = await queryPermissions();
  let permission = permissionStateOf(permissions, space);
  environment.targetAddressSpace = space;
  environment.permissions = permissions;

  add({
    id: "environment",
    status: mixedContent ? "warning" : "passed",
    code: mixedContent ? "mixed_content_risk" : undefined,
  });

  if (options.observation) {
    add({
      id: "manual",
      status: options.observation === "saw_getname_page" ? "passed" : "warning",
      code: options.observation,
    });
  }

  // --- permission: may this page call the local network at all? -------------
  // Settled before the getname is judged: with the permission unanswered, a
  // request the browser holds (or refuses) and a getname that does not answer
  // are the same silence (or the same failure) to this page.
  const healthUrl = new URL("health", base).toString();
  let health: IAttempt | undefined;
  let permissionReported = false;
  const reportPermission = (check: Omit<ICheck, "id">) => {
    if (!permissionReported) {
      permissionReported = true;
      add({ id: "permission", ...check });
    }
  };
  const readPermission = async () => {
    permissions = await queryPermissions();
    permission = permissionStateOf(permissions, space);
    environment.permissions = permissions;
  };
  // What the permission step says once the getname's fate is known and the
  // permission is not what decided it.
  const permissionCheck = (answered: boolean): Omit<ICheck, "id"> => {
    if (permission === "granted") {
      return { status: "passed", code: "permission_granted" };
    }
    if (permission === "denied") {
      // blocked, and the getname answers all the same: it is not local
      return { status: "warning", code: "local_network_denied" };
    }
    if (permission === "prompt" && !answered) {
      return { status: "warning", code: "permission_pending" };
    }
    // a public address, a browser without this permission, or a getname that
    // answered without the browser having to ask
    return { status: "skipped", code: "permission_not_required" };
  };

  // (a http getname with a name is refused from a https page whatever the
  // permission says: nothing to wait for)
  if (
    permission === "prompt" &&
    !options.skipPermissionWait &&
    !(mixedContent && space === "hostname")
  ) {
    progress("permission");
    options.onPermissionPrompt?.();
    const settled = await settlePermission(healthUrl, space);
    health = settled.health;
    await readPermission();

    if (!health && permission === "prompt") {
      // No answer to the prompt (or no prompt: not every browser asks before
      // it connects). The page says how to give the permission, and offers a
      // run that does not wait for it to whoever saw no prompt.
      reportPermission({ status: "failed", code: "permission_pending" });
      return finish();
    }
  }

  if (permission === undefined || permission === "granted") {
    reportPermission(permissionCheck(true));
  }

  // A run that does not wait for the permission (the person saw no prompt):
  // should the browser ask after all, the page still says what to answer.
  const unanswered = permission === "prompt";
  if (unanswered && options.skipPermissionWait) {
    options.onPermissionPrompt?.();
  }

  // --- reachability: does a request from this browser get an answer? --------
  // With the permission denied (or unanswered, in a run that does not wait for
  // it) the step that fails is only known after the request.
  progress(permissionReported ? "reachability" : "permission");
  health ??= await attempt(healthUrl, { mode: "cors" }, timeoutMs, true);
  await readPermission();

  if (!health.response && unanswered && permission === "granted") {
    // the prompt was answered while the request waited behind it: the time
    // spent on it is not the getname's
    reportPermission(permissionCheck(true));
    progress("reachability");
    health = await attempt(healthUrl, { mode: "cors" }, timeoutMs, true);
    await readPermission();
  }

  if (!health.response) {
    // every failure looks the same from here; narrow it down
    let code = "unreachable";

    if (health.timedOut) {
      // Silence. What the browser blocks (a denied permission, mixed content)
      // fails at once, so those are out: no path from this network to the
      // getname. Unless the permission is still unanswered (a run that does
      // not wait for it): a request held behind a prompt is the same silence,
      // so nothing is said about the network - the getname's own tab, which
      // needs no permission, tells the two apart ("unreachable").
      if (permission !== "prompt") code = "timeout";
    } else {
      // It failed at once. A request that ignores CORS tells whether the
      // getname is there: an answer means it only refuses this origin. Only
      // with no answer at all is a browser block (permission, mixed content)
      // taken for the cause.
      const opaque = await attempt(healthUrl, { mode: "no-cors" }, timeoutMs);
      await readPermission();

      if (opaque.response) {
        code = "cors";
      } else if (opaque.timedOut) {
        // A request that failed at once and now gets no answer: with the
        // permission unanswered, this one is waiting behind the prompt. In a
        // run that does not wait for the permission that verdict would only
        // offer the same run again: the tab tells instead ("unreachable").
        if (permission !== "prompt") code = "timeout";
        else if (!options.skipPermissionWait) code = "permission_pending";
      } else if (permission === "denied") {
        code = "local_network_denied";
      } else if (mixedContent) {
        code = "mixed_content";
      }
    }

    if (
      !permissionReported &&
      (code === "local_network_denied" || code === "permission_pending")
    ) {
      // the getname was never reached: the step that failed is the permission
      reportPermission({ status: "failed", code });
      return finish();
    }

    reportPermission(permissionCheck(false));
    add({
      id: "reachability",
      status: "failed",
      code,
      durationMs: health.durationMs,
      detail: environment.online ? undefined : "navigator.onLine = false",
    });
    return finish();
  }

  reportPermission(permissionCheck(true));
  progress("reachability");

  let legacy = false;
  if (health.response.status === 404) {
    // a getname older than the health check: its root still says it is alive
    const root = await attempt(base.toString(), { mode: "cors" }, timeoutMs);

    if (root.response?.ok) {
      legacy = true;
      health = root;
    }
  }

  add({
    id: "reachability",
    status: legacy ? "warning" : "passed",
    code: legacy ? "legacy_version" : undefined,
    httpStatus: health.response!.status,
    durationMs: health.durationMs,
  });

  // --- health: is what answered a healthy getname? --------------------------
  let authEnabled: boolean | null = null;

  if (legacy) {
    add({ id: "health", status: "skipped", code: "legacy_version" });
    add({ id: "database", status: "skipped", code: "legacy_version" });
  } else {
    const body = health.response!.ok ? health.body : null;

    if (!health.response!.ok) {
      add({
        id: "health",
        status: "failed",
        code: "http_error",
        httpStatus: health.response!.status,
      });
      return finish();
    }

    if (body?.status !== "healthy") {
      add({
        id: "health",
        status: "failed",
        code: "not_healthy",
        httpStatus: health.response!.status,
        detail: clip(`status: ${String(body?.status ?? "?")}`),
      });
      return finish();
    }

    environment.getnameVersion = String(body.version ?? "").slice(0, 40);
    add({
      id: "health",
      status: "passed",
      detail: clip(`GetName ${environment.getnameVersion}`),
    });

    // --- database: can the getname read the hospital's database? ------------
    progress("database");
    const detailed = await attempt(
      new URL("health/detailed", base).toString(),
      { mode: "cors" },
      // the getname waits for the database before answering
      timeoutMs * 2,
      true,
    );
    const detail = detailed.response ? detailed.body : null;

    if (!detailed.response) {
      add({
        id: "database",
        status: "failed",
        code: detailed.timedOut ? "database_timeout" : "request_failed",
        durationMs: detailed.durationMs,
      });
      return finish();
    }

    if (detailed.response.status === 404) {
      add({ id: "database", status: "skipped", code: "not_available" });
    } else if (detail?.database?.status === "healthy") {
      authEnabled =
        typeof detail.auth_enabled === "boolean" ? detail.auth_enabled : null;
      add({
        id: "database",
        status: "passed",
        httpStatus: detailed.response.status,
        durationMs: detailed.durationMs,
        detail: clip(
          `${String(detail.database.type ?? "?")}, ${String(
            detail.database.latency_ms ?? "?",
          )} ms`,
        ),
      });
    } else {
      add({
        id: "database",
        status: "failed",
        code: detail?.database ? "unhealthy" : "http_error",
        httpStatus: detailed.response.status,
        durationMs: detailed.durationMs,
        detail: detail?.database
          ? clip(String(detail.database.type ?? ""))
          : undefined,
      });
      return finish();
    }
  }

  // --- auth_config: does the getname ask for what the config sends? ---------
  if (authEnabled === null) {
    add({ id: "auth_config", status: "skipped", code: "not_available" });
  } else if (plan.getnameType === "auth" && !authEnabled) {
    add({
      id: "auth_config",
      status: "failed",
      code: "auth_disabled_on_getname",
    });
    return finish();
  } else if (plan.getnameType !== "auth" && authEnabled && plan.customHeaders) {
    // the app answers this getname with headers of its own, which this page
    // never receives: nothing here can say whether they are the right ones
    add({ id: "auth_config", status: "skipped", code: "custom_headers" });
  } else if (plan.getnameType !== "auth" && authEnabled) {
    add({
      id: "auth_config",
      status: "failed",
      code: "auth_required_by_getname",
    });
    return finish();
  } else {
    add({ id: "auth_config", status: "passed" });
  }

  // --- lookup: does a name request go all the way to the database? ----------
  if (plan.lookup === "skip" || (!plan.nameUrl && !plan.multipleNameUrl)) {
    add({ id: "lookup", status: "skipped", code: "not_tested" });
    return finish();
  }

  const headers: Record<string, string> = {};

  if (plan.lookup === "token") {
    progress(plan.nameUrl ? "lookup" : "lookup_multiple");
    try {
      headers.Authorization = `Bearer ${await options.getAuthToken()}`;
    } catch {
      add({
        id: plan.nameUrl ? "lookup" : "lookup_multiple",
        status: "failed",
        code: "token_unavailable",
      });
      return finish();
    }
  }

  // One name request, judged by its status alone: the body is never read, so
  // found or not, no name is kept or shown. Returns whether it passed.
  const lookup = async (
    id: CheckId,
    url: string,
    init: RequestInit,
    passes: Record<number, string>,
  ): Promise<boolean> => {
    progress(id);
    const answer = await attempt(url, { mode: "cors", ...init }, timeoutMs);

    if (!answer.response) {
      // the getname answered /health a moment ago: what changed is the request
      // (its headers ask for a CORS preflight)
      add({
        id,
        status: "failed",
        code: answer.timedOut ? "lookup_timeout" : "preflight_blocked",
        durationMs: answer.durationMs,
      });
      return false;
    }

    const httpStatus = answer.response.status;
    const passed = passes[httpStatus];

    add({
      id,
      status: passed ? "passed" : "failed",
      code:
        passed ??
        (httpStatus === 401 || httpStatus === 403
          ? plan.lookup === "token"
            ? "token_refused"
            : "unauthorized"
          : "lookup_error"),
      httpStatus,
      durationMs: answer.durationMs,
    });

    return Boolean(passed);
  };

  // one patient: the getname answers an id it does not know with 400; a 404
  // is a wrong path
  if (
    plan.nameUrl &&
    !(await lookup(
      "lookup",
      plan.nameUrl.replace(ID_FLAG, LOOKUP_ID),
      { headers },
      { 200: "found", 400: "not_found_as_expected" },
    ))
  ) {
    return finish();
  }

  // many patients in one request, as the lists of the app ask: a url of its
  // own, which can be wrong or blocked while the single one works
  if (plan.multipleNameUrl) {
    await lookup(
      "lookup_multiple",
      plan.multipleNameUrl,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ patients: [Number(LOOKUP_ID)] }),
      },
      { 200: "answered" },
    );
  }

  return finish();
};

/**
 * What the getname's own tab can show for a plan: a http getname has no
 * certificate to warn about, and an ip (or localhost) has no name to resolve.
 */
export const observationOptions = (plan: IValidationPlan): Observation[] => {
  const base = parseBaseUrl(plan);
  const options: Observation[] = ["saw_getname_page"];

  if (!base) {
    return options;
  }

  if (base.protocol === "https:") {
    options.push("saw_security_warning");
  }
  options.push("saw_refused");
  if (addressSpaceOf(base.hostname) === "hostname") {
    options.push("saw_not_found");
  }
  options.push("saw_timeout");

  return options;
};

/** Host, port and protocol of the getname, for a message to who runs the network. */
export const serverOf = (
  plan: IValidationPlan,
): { host: string; port: string; protocol: string } | null => {
  const base = parseBaseUrl(plan);

  if (!base) {
    return null;
  }

  return {
    host: base.hostname,
    port: base.port || (base.protocol === "https:" ? "443" : "80"),
    protocol: base.protocol.replace(":", ""),
  };
};

/**
 * Calls back when a local network permission of this site changes (the person
 * allowed it in the site settings). Returns the function that stops watching.
 */
export const watchPermissions = (onChange: () => void): (() => void) => {
  const watched: PermissionStatus[] = [];
  let stopped = false;

  PERMISSION_NAMES.forEach(async (name) => {
    try {
      const status = await navigator.permissions.query({
        name: name as PermissionName,
      });

      if (stopped) return;
      status.onchange = () => {
        if (status.state !== "denied") onChange();
      };
      watched.push(status);
    } catch {
      // a name this browser does not have
    }
  });

  return () => {
    stopped = true;
    watched.forEach((status) => {
      status.onchange = null;
    });
  };
};

/** The receipt as plain text, for the person to copy and send. */
export const receiptToText = (
  plan: IValidationPlan,
  receipt: IReceipt,
  ticket?: string | null,
): string => {
  const lines = [
    `NoHarm - getname validation`,
    `date: ${new Date().toISOString()}`,
    `schema: ${plan.schema ?? "-"}`,
    `type: ${plan.getnameType ?? "-"}`,
    `url: ${plan.baseUrl ?? "-"}`,
    `result: ${receipt.status} (${receipt.diagnosis})`,
    `ticket: ${ticket ?? "-"}`,
    `origin: ${receipt.environment.pageOrigin}`,
    `browser: ${receipt.environment.browser ?? "-"} (${receipt.environment.platform ?? "-"})`,
    `user agent: ${receipt.environment.userAgent}`,
    `address: ${receipt.environment.targetAddressSpace ?? "-"}`,
    `permissions: ${
      Object.entries(receipt.environment.permissions ?? {})
        .map(([name, state]) => `${name}=${state}`)
        .join(", ") || "-"
    }`,
    `getname version: ${receipt.environment.getnameVersion ?? "-"}`,
    "",
    ...receipt.checks.map((check) =>
      [
        check.id,
        check.status,
        check.code ?? "",
        check.httpStatus !== undefined ? `http ${check.httpStatus}` : "",
        check.durationMs !== undefined ? `${check.durationMs} ms` : "",
        check.detail ?? "",
      ]
        .filter(Boolean)
        .join(" | "),
    ),
  ];

  return lines.join("\n");
};
