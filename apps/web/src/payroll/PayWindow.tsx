// The window all of Bảng lương opens in: in the middle of the screen, on a phone the whole screen. Title and buttons stay, the middle scrolls.
import type { ReactNode } from 'react';
import { Alert, Modal } from 'antd';
import { useMedia } from '../look/screen';

/** The same width as in payroll.css. */
export const usePhone = () => useMedia('(max-width: 767px)');

/** `err` stands over the buttons, where the person just pressed. `tall`: for a list, so that the window does not jump when the list gets shorter.
 *  `fromTop`: for a window that grows while it is open: it only gets longer below, and what was pressed stays under the finger.
 *  A click beside the window closes it: `onClose` has to ask when something was typed. Not while `busy`: an error of the save would be missed. */
export function PayWindow({ title, width, tall, fromTop, err, busy, footer, onClose, children }: { title: ReactNode; width: number; tall?: boolean; fromTop?: boolean; err: string | null; busy: boolean; footer?: ReactNode; onClose: () => void; children: ReactNode }) {
  const phone = usePhone();
  return (
    <Modal
      open
      centered={!phone && !fromTop}
      width={phone ? '100%' : width}
      className={`hg-pay${tall ? ' tall' : ''}${fromTop ? ' from-top' : ''}`}
      title={title}
      mask={{ closable: !busy }}
      onCancel={onClose}
      footer={err || footer ? (
        <>
          {err && <Alert type="error" showIcon title={err} style={{ marginBottom: footer ? 12 : 0, textAlign: 'left' }} />}
          {footer && <div className="hg-pay-foot">{footer}</div>}
        </>
      ) : null}
    >
      {children}
    </Modal>
  );
}
