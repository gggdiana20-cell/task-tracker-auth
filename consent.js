const supabaseUrl = "https://bxyogngvaklkgbrqvnry.supabase.co";
const supabaseKey = "sb_publishable_5_RjZ8e1H1uLZOZe_zBK3A_r_24Mc2I";

const supabaseClient = window.supabase.createClient(
    supabaseUrl,
    supabaseKey
);

const statusMessage = document.getElementById("status-message");

const loginSection = document.getElementById("login-section");
const loginForm = document.getElementById("login-form");

const consentSection = document.getElementById("consent-section");
const clientName = document.getElementById("client-name");
const userEmail = document.getElementById("user-email");
const permissionsList = document.getElementById("permissions-list");

const approveButton = document.getElementById("approve-button");
const denyButton = document.getElementById("deny-button");
const urlParams = new URLSearchParams(window.location.search);
const authorizationId = urlParams.get("authorization_id");

async function initializeConsent() {
    loginSection.hidden = true;
    consentSection.hidden = true;

    approveButton.disabled = true;
    denyButton.disabled = true;

    clientName.textContent = "";
    userEmail.textContent = "";
    permissionsList.replaceChildren();

    if (!authorizationId || !authorizationId.trim()) {
        statusMessage.textContent =
            "Ошибка: отсутствует идентификатор запроса авторизации.";
        return;
    }

    statusMessage.textContent =
        "Проверяем сессию пользователя...";

    const { data, error } = await supabaseClient.auth.getSession();

    if (error) {
        statusMessage.textContent =
            "Не удалось проверить сессию пользователя.";
        return;
    }

    if (!data.session) {
        statusMessage.textContent =
            "Войдите в аккаунт для продолжения.";

        loginSection.hidden = false;
        return;
    }

    statusMessage.textContent =
        "Пользователь авторизован.";

    userEmail.textContent = data.session.user.email;

    statusMessage.textContent =
        "Загружаем сведения о запросе авторизации...";

    const {
        data: authorizationDetails,
        error: authorizationError
    } = await supabaseClient.auth.oauth.getAuthorizationDetails(
        authorizationId
    );

    if (authorizationError || !authorizationDetails) {
        statusMessage.textContent =
            "Не удалось получить сведения о запросе авторизации.";
        return;
    }

    if (!("authorization_id" in authorizationDetails)) {
        const redirectUrl = authorizationDetails.redirect_url;

        if (typeof redirectUrl !== "string" || !redirectUrl.trim()) {
            statusMessage.textContent =
                "Не удалось продолжить авторизацию.";
            return;
        }

        statusMessage.textContent =
            "Продолжаем авторизацию с ранее выданным согласием...";

        window.location.assign(redirectUrl);
        return;
    }

    const allowedClientId =
        "ff64d013-ecba-4088-ae42-d80b38d1900a";

    if (authorizationDetails.client?.id !== allowedClientId) {
        statusMessage.textContent =
            "Подключение этого приложения не разрешено.";
        return;
    }

    clientName.textContent =
        authorizationDetails.client?.name || "Task Tracker";

    permissionsList.replaceChildren();

    const scopes = (authorizationDetails.scope || "")
        .split(/\s+/)
        .filter(Boolean);

    const scopeDescriptions = {
        openid: "Подтверждение личности пользователя",
        email: "Доступ к электронной почте",
        profile: "Доступ к информации профиля",
        phone: "Доступ к номеру телефона"
    };

    for (const scope of scopes) {
        const item = document.createElement("li");

        item.textContent =
            scopeDescriptions[scope] || scope;

        permissionsList.appendChild(item);
    }

    if (scopes.length === 0) {
        const item = document.createElement("li");

        item.textContent =
            "Разрешения не указаны в запросе.";

        permissionsList.appendChild(item);
    }

    const tasksPermission = document.createElement("li");

    tasksPermission.textContent =
        "Чтение ваших задач, описаний, сроков, статусов выполнения, приоритетов, связей с проектами и родительскими задачами, а также категорий, подкатегорий и проектов.";

    permissionsList.appendChild(tasksPermission);

    const accessRestriction = document.createElement("li");

    accessRestriction.textContent =
        "Создание и редактирование задач, изменение сроков и приоритетов, завершение и повторное открытие задач. Создание категорий и подкатегорий, распределение задач между ними. Создание и редактирование проектов, привязка и отвязка задач от проектов, создание подзадач и изменение их связи с родительской задачей (один уровень вложенности). Удаление задач, категорий, подкатегорий и проектов недоступно.";

    permissionsList.appendChild(accessRestriction);

    statusMessage.textContent =
        "Проверьте сведения о подключаемом приложении.";

    consentSection.hidden = false;

    approveButton.disabled = false;
    denyButton.disabled = false;
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    const submitButton = loginForm.querySelector(
        'button[type="submit"]'
    );

    submitButton.disabled = true;

    statusMessage.textContent = "Выполняется вход...";

    try {
        const { error } = await supabaseClient.auth.signInWithPassword({
            email: email,
            password: password
        });

        if (error) {
            statusMessage.textContent =
                "Не удалось войти. Проверьте почту и пароль.";
            return;
        }

        loginForm.reset();
        loginSection.hidden = true;

        await initializeConsent();

    } catch {
        statusMessage.textContent =
            "Произошла ошибка. Попробуйте ещё раз.";
    } finally {
        submitButton.disabled = false;
    }
});

async function handleAuthorization(approved) {
    approveButton.disabled = true;
    denyButton.disabled = true;

    let writeGrantAttempted = false;

    statusMessage.textContent = approved
        ? "Предоставляем доступ..."
        : "Отклоняем запрос...";

    try {
        if (approved) {
            writeGrantAttempted = true;

            const { data: granted, error: grantError } =
                await supabaseClient.rpc("dotactive_grant_write_v4");

            if (grantError || granted !== true) {
                throw new Error("Не удалось сохранить согласие");
            }
        }

        const { data, error } = approved
            ? await supabaseClient.auth.oauth.approveAuthorization(
                authorizationId,
                { skipBrowserRedirect: true }
            )
            : await supabaseClient.auth.oauth.denyAuthorization(
                authorizationId,
                { skipBrowserRedirect: true }
            );

        if (error || !data?.redirect_url) {
            throw new Error("Ошибка обработки запроса");
        }

        statusMessage.textContent =
            "Перенаправляем в приложение...";

        window.location.assign(data.redirect_url);

    } catch {
        if (writeGrantAttempted) {
            try {
                const { data: revoked, error: revokeError } =
                    await supabaseClient.rpc("dotactive_revoke_write");

                if (revokeError || revoked !== true) {
                    throw new Error("Ошибка отзыва согласия");
                }
            } catch {
                statusMessage.textContent =
                    "Авторизация не завершена. " +
                    "Не удалось подтвердить отзыв разрешения. " +
                    "Не подключайте приложение повторно до проверки доступа.";

                return;
            }
        }

        statusMessage.textContent =
            "Не удалось обработать запрос авторизации. " +
            "Обновите страницу.";
    }
}

approveButton.addEventListener("click", () => {
    handleAuthorization(true);
});

denyButton.addEventListener("click", () => {
    handleAuthorization(false);
});

initializeConsent().catch(() => {
    loginSection.hidden = true;
    consentSection.hidden = true;

    approveButton.disabled = true;
    denyButton.disabled = true;

    statusMessage.textContent =
        "Не удалось загрузить страницу авторизации. Обновите страницу.";
});
