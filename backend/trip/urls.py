from django.urls import path
from .views import TripCalculateView, CitySuggestView

urlpatterns = [
    path('trip/calculate/', TripCalculateView.as_view(), name='trip-calculate'),
    path('cities/', CitySuggestView.as_view(), name='city-suggest'),
]
