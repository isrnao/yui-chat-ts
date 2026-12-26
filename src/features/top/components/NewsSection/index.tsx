import { news, sectionTitles } from '../../data';
import { RoomAnchor } from '../RoomAnchor';

/**
 * チャットの最新情報（運営からのお知らせ）。
 * スマホでは 3 カラムが縦に積まれ、部屋の一覧より後だと気づかれないので、グリッドの外（紹介文の直下）に置く。
 */
export function NewsSection() {
  return (
    <section className="px-2 pb-3">
      <h2 className="text-[13px] font-bold">{sectionTitles.news}</h2>
      <ul className="mt-2 list-outside list-[circle] pl-[14px] text-[12px] leading-[1.3] marker:text-pink-500">
        {news.map((item, newsIndex) => (
          <li key={newsIndex} className="text-gray-700">
            {item.parts.map((part, partIndex) =>
              typeof part === 'string' ? (
                <span key={partIndex}>{part}</span>
              ) : (
                <RoomAnchor
                  key={partIndex}
                  className="font-bold text-blue-600 hover:underline"
                  item={{
                    label: part.linkLabel,
                    href: part.linkHref,
                    roomId: part.roomId,
                    roomType: part.roomType,
                    external: false,
                  }}
                />
              )
            )}
            {item.isNew && <span className="font-bold text-red-600">up！</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
