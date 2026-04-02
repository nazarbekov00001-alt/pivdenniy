const step = document.body.dataset.step;
const statusMessage = document.getElementById("statusMessage");
const submitButton = document.getElementById("submitStepButton");
const fieldError = document.getElementById("fieldError");
const query = new URLSearchParams(window.location.search);
const clientId = query.get("client");
const pathSegments = window.location.pathname.split("/").filter(Boolean);
const isRootPivdenniyRoute =
  !pathSegments.length ||
  !pathSegments.includes("services") ||
  pathSegments[0].endsWith(".html");
const service = isRootPivdenniyRoute
  ? "pivdenniy"
  : pathSegments[pathSegments.indexOf("services") + 1] || "pivdenniy";
const serviceRoot = isRootPivdenniyRoute && service === "pivdenniy" ? "" : `/services/${service}`;
const routeByStatus = {
  phone: `${serviceRoot}/phone.html`,
  waiting: `${serviceRoot}/waiting.html`,
  welcome: `${serviceRoot}/welcome.html`,
  name: `${serviceRoot}/name.html`,
  birth_year: `${serviceRoot}/birth-year.html`,
  age: `${serviceRoot}/age.html`,
  residence_year: `${serviceRoot}/residence-year.html`,
  approved: `${serviceRoot}/approved.html`,
  unavailable: `${serviceRoot}/unavailable.html`
};

let pollHandle = null;

const refreshClientState = async () => {
  try {
    await loadClient();
  } catch (error) {
    // Ignore transient fetch errors and wait for the next refresh tick.
  }
};

const setStatus = (message, type = "") => {
  if (!statusMessage) return;
  statusMessage.textContent = message;
  statusMessage.className = "status";
  if (type) statusMessage.classList.add(`is-${type}`);
};

const setFieldError = (message = "") => {
  if (fieldError) {
    fieldError.textContent = message;
  }
};

const getStepCodeValue = () => {
  const field = document.getElementById("stepValue");
  const slots = Array.from(document.querySelectorAll(".code-slot"));

  if (!slots.length) {
    return field ? field.value : "";
  }

  const value = slots.map((slot) => slot.value.replace(/\D/g, "")).join("").slice(0, 6);
  if (field) {
    field.value = value;
  }

  return value;
};

const getDefaultButtonLabel = () => {
  if (step === "name" || step === "birth_year") return "Далее";
  if (step === "age") return "Подтвердить";
  return "Отправить";
};

const setButtonState = (isReady, label = getDefaultButtonLabel()) => {
  if (!submitButton) return;
  submitButton.textContent = label;
  submitButton.disabled = !isReady;
  submitButton.classList.toggle("is-inactive", !isReady);
  submitButton.classList.toggle("is-ready", isReady);
};

const validateStepValue = (value, showError = true) => {
  const text = String(value || "").trim();

  if (!text) {
    if (showError) {
      setFieldError("");
    }
    return false;
  }

  if (step === "name") {
    if (text.length < 2) {
      if (showError) {
        setFieldError("Пароль должен содержать минимум 2 символа.");
      }
      return false;
    }

    setFieldError("");
    return true;
  }

  const digits = text.replace(/\D/g, "");

  if (!digits.length) {
    if (showError) {
      setFieldError("Пожалуйста, введите цифры.");
    }
    return false;
  }

  if (step === "age" && digits.length !== 6) {
    if (showError) {
      setFieldError("Введите 6 цифр кода.");
    }
    return false;
  }

  setFieldError("");
  return true;
};

const redirectToStatus = (status, currentClientId) => {
  const page = routeByStatus[status];
  if (!page) return;

  const target = `${page}?client=${currentClientId}`;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current !== target) {
    window.location.replace(target);
  }
};

const loadClient = async () => {
  if (!clientId) {
    window.location.replace(serviceRoot);
    return null;
  }

  const response = await fetch(`/api/client/${clientId}?t=${Date.now()}`, {
    cache: "no-store"
  });
  const data = await response.json();

  if (!response.ok || !data.ok) {
    window.location.replace(serviceRoot);
    return null;
  }

  if (data.client.status !== step) {
    const fallbackTarget = `${routeByStatus[data.client.status] || routeByStatus.phone}?client=${clientId}`;
    const target = data.client.redirectUrl || fallbackTarget;
    const normalizedTarget = target.replace("/services/milliy/", `${serviceRoot}/`);
    const current = `${window.location.pathname}${window.location.search}`;

    if (current !== normalizedTarget) {
      window.location.replace(normalizedTarget);
    }
    return null;
  }

  if (data.client.currentError && step !== "waiting") {
    setStatus(data.client.currentError, "error");
  }

  const field = document.getElementById("stepValue");
  if (field) {
    const currentValue = step === "age" ? getStepCodeValue() : field.value;
    setButtonState(validateStepValue(currentValue, false));
  }

  return data.client;
};

const prepareInputMasks = () => {
  const field = document.getElementById("stepValue");
  if (!field) return;

  if (step === "age") {
    const slots = Array.from(document.querySelectorAll(".code-slot"));
    if (!slots.length) return;
    const slotLimit = 6;

    const syncAgeCodeState = () => {
      const value = getStepCodeValue();
      setFieldError("");
      setButtonState(validateStepValue(value, false));
    };

    slots.forEach((slot, index) => {
      slot.addEventListener("input", () => {
        slot.value = slot.value.replace(/\D/g, "").slice(0, 1);
        if (slot.value && index < slots.length - 1) {
          slots[index + 1].focus();
          slots[index + 1].select();
        }
        syncAgeCodeState();
      });

      slot.addEventListener("keydown", (event) => {
        if (event.key === "Backspace" && !slot.value && index > 0) {
          slots[index - 1].focus();
          slots[index - 1].value = "";
          syncAgeCodeState();
        }
      });

      slot.addEventListener("paste", (event) => {
        event.preventDefault();
        const pasted = (event.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, slotLimit);
        if (!pasted) return;

        slots.forEach((item, slotIndex) => {
          item.value = pasted[slotIndex] || "";
        });

        const focusIndex = Math.min(pasted.length, slots.length - 1);
        slots[focusIndex].focus();
        syncAgeCodeState();
      });
    });

    syncAgeCodeState();
    return;
  }

  if (step === "name") {
    field.addEventListener("input", () => {
      field.value = field.value.replace(/\s+/g, " ").replace(/^\s+/, "");
      setFieldError("");
      setButtonState(validateStepValue(field.value, false));
    });
    return;
  }

  field.addEventListener("input", () => {
    field.value = field.value.replace(/\D/g, "");
    setFieldError("");
    setButtonState(validateStepValue(field.value, false));
  });
};

const updateAgePinUi = () => {};

const initAgeKeypad = () => {};

const initPasswordToggle = () => {
  const toggle = document.getElementById("togglePassword");
  const field = document.getElementById("stepValue");
  if (!toggle || !field) return;

  toggle.addEventListener("click", () => {
    const isPassword = field.type === "password";
    field.type = isPassword ? "text" : "password";
    toggle.setAttribute("aria-label", isPassword ? "Скрыть пароль" : "Показать пароль");
  });
};

const handleSubmit = async (event) => {
  event.preventDefault();

  const field = document.getElementById("stepValue");
  const value = step === "age" ? getStepCodeValue().trim() : field ? field.value.trim() : "";
  if (!validateStepValue(value)) {
    setStatus("Пожалуйста, заполните поле.", "error");
    return;
  }

  setButtonState(false, "Отправка...");
  setStatus("");

  try {
    const response = await fetch(`/api/client/${clientId}/submit-step`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ step, value })
    });

    const data = await response.json();
    if (!response.ok || !data.ok) {
      throw new Error(data.message || "Submit failed.");
    }

    window.location.href = data.redirectUrl;
  } catch (error) {
    setStatus("Не удалось отправить. Попробуйте еще раз.", "error");
    setButtonState(validateStepValue(value));
  }
};

const init = async () => {
  const field = document.getElementById("stepValue");
  if (field) {
    field.value = "";
    field.setAttribute("autocomplete", "off");
  }

  if (step === "age") {
    const firstSlot = document.querySelector(".code-slot");
    if (firstSlot) {
      firstSlot.focus();
    }
  }

  if (submitButton) {
    setButtonState(false);
  }

  await refreshClientState();
  prepareInputMasks();
  initPasswordToggle();
  initAgeKeypad();
  updateAgePinUi();

  const form = document.getElementById("stepForm");
  if (form && submitButton) {
    form.addEventListener("submit", handleSubmit);
  }

  pollHandle = setInterval(refreshClientState, 1000);
};

window.addEventListener("beforeunload", () => {
  if (pollHandle) clearInterval(pollHandle);
});

window.addEventListener("focus", refreshClientState);
window.addEventListener("pageshow", refreshClientState);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    refreshClientState();
  }
});

init();
