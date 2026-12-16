import logging

from celery import shared_task

from .notifications import send_order_placed, send_status_changed

logger = logging.getLogger(__name__)


def enqueue(task, order_id):
    """Ставит задачу в очередь, не ломая запрос при недоступном брокере.

    Заказ к этому моменту уже сохранён (задача ставится из transaction.on_commit),
    поэтому падение Redis не должно превращаться в 500 у покупателя.
    """
    try:
        task.delay(order_id)
    except Exception:
        logger.exception("Брокер недоступен: задача %s не поставлена в очередь", task.name)


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_backoff_max=600, max_retries=5)
def send_order_placed_task(order_id):
    """Письмо о новом заказе. При недоступном SMTP задача повторяется с растущей паузой."""
    send_order_placed(order_id)
    logger.info("Письмо о заказе №%s отправлено", order_id)


@shared_task(autoretry_for=(OSError,), retry_backoff=True, retry_backoff_max=600, max_retries=5)
def send_status_changed_task(order_id):
    """Письмо о смене статуса заказа."""
    send_status_changed(order_id)
    logger.info("Письмо о смене статуса заказа №%s отправлено", order_id)
