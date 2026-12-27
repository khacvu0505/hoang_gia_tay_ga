// The lines of Bảng công tháng: one per person, with where they worked. A month at another branch reads as a sentence, not as codes.
import { useContext } from 'react';
import { Grid, Table } from 'antd';
import type { ColumnType } from 'antd/es/table';
import { OpenStaffCtx, StaffLink } from '../search/staffLink';
import { fold } from '../text';
import { awayFirst, placesOf, vnNumber, type MonthPerson } from './month';

type Props = { people: MonthPerson[]; month: string; /** code → street */ streets: Map<string, string>; onlyAway: boolean; onOnlyAway: (v: boolean) => void };

export function MonthTable({ people, month, streets, onlyAway, onOnlyAway }: Props) {
  const phone = Grid.useBreakpoint().md === false; // the numbers go under the name, in words
  const open = useContext(OpenStaffCtx);
  const away = awayFirst(people);
  const only = onlyAway && away.length > 0;

  const where = (p: MonthPerson) => (
    <>
      <div>{placesOf(p.branches, streets)}</div>
      {p.awayAt.map((a, i) => (
        <div key={a.code} className="go">
          {i ? 'và' : 'trong đó'} <b>{vnNumber(a.days)}</b> ngày ở {placesOf(a.code, streets)}
        </div>
      ))}
    </>
  );
  const counts = (p: MonthPerson) =>
    ([['absent', 'vắng'], ['late', 'trễ'], ['off', 'nghỉ'], ['half', 'nửa ngày']] as const)
      .filter(([k]) => p[k] > 0)
      .map(([k, word], i) => <span key={k}>{i > 0 && ' · '}<b className={k}>{vnNumber(p[k])}</b> {word}</span>);
  const number = (title: string, key: 'off' | 'half' | 'late' | 'absent'): ColumnType<MonthPerson> => ({
    title, key, align: 'right', width: 96, sorter: (a, b) => a[key] - b[key], render: (_, p) => p[key] > 0 && <b className={key}>{vnNumber(p[key])}</b>,
  });

  return (
    <section className="hg-card hg-mt">
      <div className="top">
        <span>
          <b>{people.length}</b> người{away.length > 0 && <>, <b>{away.length}</b> người có làm ở chi nhánh khác</>}
        </span>
        {away.length > 0 && (
          <button type="button" className="hg-b hg-lk" onClick={() => onOnlyAway(!only)}>
            {only ? 'Xem tất cả' : away.length === 1 ? 'Chỉ xem người này' : `Chỉ xem ${away.length} người này`}
          </button>
        )}
      </div>
      <Table<MonthPerson>
        key={only ? 'away' : 'all'}
        size="small"
        rowKey="staffId"
        onRow={(p) => ({ onClick: () => { if (!window.getSelection()?.toString()) open(p.staffId, month); }, style: { cursor: 'pointer' } })} // marking a number to copy it is not a press
        dataSource={only ? away : people}
        showSorterTooltip={false}
        pagination={{ defaultPageSize: 50, hideOnSinglePage: true, showSizeChanger: false }}
        columns={[
          {
            title: 'Nhân viên',
            key: 'name',
            width: phone ? undefined : 230,
            sorter: (a, b) => fold(a.name).localeCompare(fold(b.name)),
            render: (_, p) => (
              <>
                <StaffLink id={p.staffId} month={month}>{p.name}</StaffLink>
                <div className="hg-lb">{p.code}{p.noData > 0 && `, ${p.noData} ngày chưa có dữ liệu`}</div>
                {phone && <div className="under">{where(p)}<div className="nums">{counts(p)}</div></div>}
              </>
            ),
          },
          ...(phone ? [] : [{ title: 'Làm ở', key: 'where', render: (_: unknown, p: MonthPerson) => where(p) }]),
          { title: 'Công', key: 'work', align: 'right', width: phone ? 84 : 96, sorter: (a, b) => a.work - b.work, render: (_, p) => <b className="work">{vnNumber(p.work)}</b> },
          ...(phone ? [] : [number('Nghỉ', 'off'), number('Nửa ngày', 'half'), number('Trễ', 'late'), number('Vắng', 'absent')]),
        ]}
      />
    </section>
  );
}
