export default function Avatar({ user, size = 30 }) {
  const a = user.avatar || '';
  const style = { width: size, height: size, fontSize: size * 0.55 };
  if (a.startsWith('data:image/')) return <img className="avatar" style={style} src={a} alt="" />;
  return (
    <span className="avatar" style={style}>
      {a.startsWith('emoji:') ? a.slice(6) : user.username[0].toUpperCase()}
    </span>
  );
}
