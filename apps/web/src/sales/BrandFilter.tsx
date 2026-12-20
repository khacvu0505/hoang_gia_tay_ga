// Brand filter for Kinh doanh and Chỉ tiêu KPI: solid blue on the chosen brand (clear in light and dark), with the
// number of branches of each brand. Scrolls sideways on a phone instead of wrapping.
import { Radio, Typography } from 'antd';
import { FilterOutlined } from '@ant-design/icons';

export function BrandFilter({
  value,
  onChange,
  brands,
  branches,
}: {
  value: string;
  onChange: (v: string) => void;
  brands: string[];
  branches: { brand: string }[];
}) {
  const count = (b: string) => branches.filter((x) => x.brand === b).length;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflowX: 'auto', maxWidth: '100%' }}>
      <Typography.Text type="secondary" style={{ whiteSpace: 'nowrap' }}>
        <FilterOutlined /> Thương hiệu:
      </Typography.Text>
      <Radio.Group
        size="small"
        optionType="button"
        buttonStyle="solid"
        value={value}
        onChange={(e) => onChange(String(e.target.value))}
        style={{ whiteSpace: 'nowrap' }}
        options={[
          { value: 'all', label: `Tất cả (${branches.length})` },
          ...brands.map((b) => ({ value: b, label: `${b} (${count(b)})` })),
        ]}
      />
    </div>
  );
}
