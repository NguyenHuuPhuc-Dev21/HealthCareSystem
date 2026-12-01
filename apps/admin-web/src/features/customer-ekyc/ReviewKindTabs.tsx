import { Link, useLocation } from 'react-router-dom';

/** Chuyển giữa hai hàng đợi duyệt: hồ sơ điều dưỡng (A2) và eKYC khách hàng. */
export function ReviewKindTabs() {
  const { pathname } = useLocation();
  const customer = pathname.startsWith('/customer-ekyc');
  return (
    <div className="tabs" role="tablist" aria-label="Loại hồ sơ cần duyệt">
      <Link to="/nurse-verification" role="tab" aria-selected={!customer} className={`tab${!customer ? ' active' : ''}`}>
        Hồ sơ điều dưỡng
      </Link>
      <Link to="/customer-ekyc" role="tab" aria-selected={customer} className={`tab${customer ? ' active' : ''}`}>
        eKYC khách hàng
      </Link>
    </div>
  );
}
