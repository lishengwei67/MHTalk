const OPTIONS = [
  { value: "EVERYONE", label: "所有人", hint: "任何 MHTalk 用户都能看到" },
  { value: "MUTUALS", label: "互关好友", hint: "仅你和对方互相关注时可见" },
];

export default function StatusPrivacyEditor({ value, onChange }) {
  return <>
    <p className="section-label section-label--muted">谁可以看我的状态</p>
    <div className="radio-list radio-list--panel">
      {OPTIONS.map((option) => <label key={option.value} className={`radio ${value.visibility === option.value ? "is-checked" : ""}`}>
        <input type="radio" name="status-privacy" checked={value.visibility === option.value} onChange={() => onChange({ visibility: option.value, users: [] })} />
        <span className="radio__dot" />
        <span className="radio__text"><span>{option.label}</span><small>{option.hint}</small></span>
      </label>)}
    </div>
  </>;
}
