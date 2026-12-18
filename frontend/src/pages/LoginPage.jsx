import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { errorMessage } from "../api/client";
import { authApi } from "../api/endpoints";
import { LogoMark } from "../components/common/Icons";
import { Spinner } from "../components/common/ui";
import { navigate } from "../router";
import { isMainlandMobile, normalizeMainlandMobile } from "../utils/authPhone";

export default function LoginPage({ onAuthenticated }) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!phone.trim() || !password) {
      setError("请输入手机号和密码。");
      return;
    }
    if (!isMainlandMobile(phone)) {
      setError("请输入有效的中国大陆 11 位手机号。");
      return;
    }
    setBusy(true);
    try {
      const data = await authApi.login(normalizeMainlandMobile(phone), password);
      await onAuthenticated(data);
    } catch (err) {
      setError(errorMessage(err, "登录失败，请检查手机号和密码。"));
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
        <h1>登录 MHTalk</h1>
        <p className="auth__lead">使用手机号和密码登录你的 MHTalk 账号。</p>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        <div className="field">
          <label htmlFor="login-phone">手机号</label>
          <input
            id="login-phone"
            type="tel"
            autoComplete="tel-national"
            inputMode="numeric"
            maxLength={18}
            placeholder="138 0013 8000"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            autoFocus
          />
        </div>
        <div className="field">
          <label htmlFor="login-password">密码</label>
          <div className="field__password">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button type="button" className="icon-btn" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "隐藏密码" : "显示密码"}>
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? <Spinner size={18} /> : "登录"}
        </button>
        <p className="auth__switch">
          还没有 MHTalk 账号？{" "}
          <a href="/signup" onClick={(event) => { event.preventDefault(); navigate("/signup"); }}>
            注册
          </a>
        </p>
      </form>
      <p className="auth__foot">消息会在所有已打开的标签页和设备间实时同步。</p>
    </div>
  );
}
