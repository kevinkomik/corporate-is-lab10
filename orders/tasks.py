import logging

from celery import shared_task

from .notifications import send_order_placed, send_status_changed

logger = logging.getLogger(__name__)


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
