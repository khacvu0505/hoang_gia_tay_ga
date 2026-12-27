// The one box for a time of day: typed or picked, and kept when the person clicks elsewhere (antd by itself drops it unless "OK" is pressed).
import { Button, TimePicker, type TimePickerProps } from 'antd';
import { TIME_FORMATS } from '../text';

/** Leaving the box keeps the time, but nothing on a phone says so. */
const timeDone = () => (
  <Button type="primary" size="small" block style={{ margin: '6px 0' }} onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>
    Xong
  </Button>
);

export function TimeBox(props: TimePickerProps) {
  return <TimePicker className="hg-time" format={TIME_FORMATS} needConfirm={false} allowClear={false} showNow={false} renderExtraFooter={timeDone} {...props} />;
}
