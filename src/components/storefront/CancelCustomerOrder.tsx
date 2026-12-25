import { useShop } from '../../context/ShopContext';
import type { Order } from '../../types';
import { OrderCancellationForm } from '../common/OrderCancellation';

export function CancelCustomerOrder({ order, onClose }: { order: Order; onClose: () => void }) {
  const { cancelCustomerOrder, refreshOrdersFromFirestore } = useShop();
  return <OrderCancellationForm order={order} canCancel={Boolean(order.canCustomerChange)} onClose={onClose}
    onConfirm={async (revision, remark) => {
      try {
        await cancelCustomerOrder(order.id, revision, remark);
      } catch (failure) {
        void refreshOrdersFromFirestore().catch(() => {});
        throw failure;
      }
    }} />;
}
