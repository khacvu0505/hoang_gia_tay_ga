/** Big number with a small unit. */
export function Money({ v }: { v: number }) {
  return (
    <>
      {Math.round(v).toLocaleString('vi-VN')}
      <small>đ</small>
    </>
  );
}
