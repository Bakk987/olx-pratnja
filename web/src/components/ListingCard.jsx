export default function ListingCard({ item, extra, actions }) {
  return (
    <div className="listing">
      <a href={item.url} target="_blank" rel="noreferrer" className="thumb">
        {item.image ? <img src={item.image} alt="" loading="lazy" /> : <div className="noimg">bez slike</div>}
      </a>
      <div className="listing-body">
        <a href={item.url} target="_blank" rel="noreferrer" className="listing-title">
          {item.title}
        </a>
        <div className="price">{item.displayPrice}</div>
        {item.labels?.length > 0 && <div className="muted small">{item.labels.join(' · ')}</div>}
        {extra}
      </div>
      {actions && <div className="listing-actions">{actions}</div>}
    </div>
  );
}
