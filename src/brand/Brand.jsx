import './brand.css';

export default function Brand({ inverse = false, subtitle = 'Dairy farm' }) {
  return (
    <div className={'aikya-brand' + (inverse ? ' aikya-brand--inverse' : '')} aria-label="Aikya Farms">
      <span className="aikya-mark" aria-hidden="true"><span /></span>
      <span className="aikya-wordmark">
        <strong>AIKYA<span> FARMS</span></strong>
        <small>{subtitle}</small>
      </span>
    </div>
  );
}
