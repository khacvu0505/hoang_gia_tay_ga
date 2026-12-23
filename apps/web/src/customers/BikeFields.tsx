import { Col, Form, Input, Row } from 'antd';
import { digits, isPlate } from './customers';

/** Biển số + loại xe, the same in "Thêm khách hàng" and "Thêm xe". */
export function BikeFields({ required }: { required?: boolean }) {
  return (
    <Row gutter={12}>
      <Col xs={24} sm={10}>
        <Form.Item
          name="plate"
          label="Biển số"
          extra="4 hoặc 5 số cuối"
          dependencies={['bike']}
          rules={[
            ({ getFieldValue }) => ({
              validator: async (_, v) => {
                if (digits(v) ? !isPlate(v) : required || (getFieldValue('bike') as string | undefined)?.trim()) throw new Error('Nhập 4 hoặc 5 số cuối của biển số');
              },
            }),
          ]}
        >
          <Input inputMode="numeric" maxLength={12} placeholder="Ví dụ: 284.13" />
        </Form.Item>
      </Col>
      <Col xs={24} sm={14}>
        <Form.Item name="bike" label="Loại xe">
          <Input maxLength={100} placeholder="Ví dụ: Vision" />
        </Form.Item>
      </Col>
    </Row>
  );
}
