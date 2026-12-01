import { Link, useLocation } from 'react-router-dom';

/** Chuyển giữa các hàng đợi duyệt: hồ sơ điều dưỡng (A2), eKYC khách hàng, yêu cầu xoá dữ liệu. */
export function ReviewKindTabs() {
  const { pathname } = useLocation();
  const customer = pathname.startsWith('/customer-ekyc');
  const privacy = pathname.startsWith('/privacy-requests');
  const nurse = !customer && !privacy;
  return (
    <div className="tabs" role="tablist" aria-label="Loại hồ sơ cần duyệt">
      <Link to="/nurse-verification" role="tab" aria-selected={nurse} className={`tab${nurse ? ' active' : ''}`}>
        Hồ sơ điều dưỡng
      </Link>
      <Link to="/customer-ekyc" role="tab" aria-selected={customer} className={`tab${customer ? ' active' : ''}`}>
        eKYC khách hàng
      </Link>
      <Link to="/privacy-requests" role="tab" aria-selected={privacy} className={`tab${privacy ? ' active' : ''}`}>
        Yêu cầu xoá dữ liệu
      </Link>
    </div>
  );
}
