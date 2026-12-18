import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { errorMessage } from "../api/client";
import { authApi } from "../api/endpoints";
import { LogoMark } from "../components/common/Icons";
import { Spinner } from "../components/common/ui";
import { navigate } from "../router";
import { isMainlandMobile, normalizeMainlandMobile } from "../utils/authPhone";

/** Field-level errors from DRF ({field: [messages]}) */
function fieldErrors(error) {
  const data = error?.response?.data;
  if (!data || typeof data !== "object") return {};
  return Object.fromEntries(
    Object.entries(data).map(([field, value]) => [field, Array.isArray(value) ? value.join(" ") : String(value)]),
  );
}

export default function SignupPage({ onAuthenticated }) {
  const [form, setForm] = useState({ display_name: "", phone: "", password: "", confirm: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  function validate() {
    const next = {};
    if (!form.display_name.trim()) next.display_name = "请输入昵称。";
    if (!isMainlandMobile(form.phone)) next.phone_number = "请输入有效的中国大陆 11 位手机号。";
    if (form.password.length < 8) next.password = "密码至少需要 8 个字符。";
    if (form.password !== form.confirm) next.confirm = "两次输入的密码不一致。";
    return next;
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    const local = validate();
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const data = await authApi.register({
        display_name: form.display_name.trim(),
        phone_number: normalizeMainlandMobile(form.phone),
        password: form.password,
      });
      if (data.access) {
        await onAuthenticated(data);
      } else {
        const login = await authApi.login(normalizeMainlandMobile(form.phone), form.password);
        await onAuthenticated(login);
      }
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      setError(Object.keys(fields).length ? "" : errorMessage(err, "注册失败，请重试。"));
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth__brand">
        <LogoMark size={36} />
        <span>MHTalk</span>
      </div>
      <form className="auth__card" onSubmit={submit} noValidate>
        <h1>创建账号</h1>
        <p className="auth__lead">使用中国大陆手机号注册 MHTalk。</p>
        {error ? <div className="form-error" role="alert">{error}</div> : null}

        <div className="field">
          <label htmlFor="su-name">昵称</label>
          <input id="su-name" value={form.display_name} onChange={update("display_name")} autoComplete="name" maxLength={100} autoFocus />
          {errors.display_name ? <span className="field__error">{errors.display_name}</span> : null}
        </div>
        <div className="field">
          <label htmlFor="su-phone">手机号</label>
          <input id="su-phone" type="tel" inputMode="numeric" maxLength={18} placeholder="138 0013 8000" value={form.phone} onChange={update("phone")} autoComplete="tel-national" />
          {errors.phone_number ? <span className="field__error">{errors.phone_number}</span> : <span className="field__hint">请输入 11 位中国大陆手机号，支持 1 开头、第二位为 3 至 9 的号码。</span>}
        </div>
        <div className="field">
          <label htmlFor="su-password">密码</label>
          <div className="field__password">
            <input id="su-password" type={showPassword ? "text" : "password"} value={form.password} onChange={update("password")} autoComplete="new-password" />
            <button type="button" className="icon-btn" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "隐藏密码" : "显示密码"}>
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password ? <span className="field__error">{errors.password}</span> : null}
        </div>
        <div className="field">
          <label htmlFor="su-confirm">确认密码</label>
          <input id="su-confirm" type={showPassword ? "text" : "password"} value={form.confirm} onChange={update("confirm")} autoComplete="new-password" />
          {errors.confirm ? <span className="field__error">{errors.confirm}</span> : null}
        </div>

        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? <Spinner size={18} /> : "注册"}
        </button>
        <p className="auth__switch">
          已有账号？{" "}
          <a href="/login" onClick={(event) => { event.preventDefault(); navigate("/login"); }}>
            登录
          </a>
        </p>
      </form>
    </div>
  );
}
