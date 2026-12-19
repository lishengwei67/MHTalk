from django.urls import path

from .views import NotificationsAPIView, PeopleAPIView, FollowAPIView, PostCommentsAPIView, PostDetailAPIView, PostLikeAPIView, PostListCreateAPIView, ProfileAPIView, ProfileConnectionsAPIView, ProfilePostsAPIView

app_name = "social"

urlpatterns = [
    path("notifications/", NotificationsAPIView.as_view(), name="notifications"),
    path("users/", PeopleAPIView.as_view(), name="people"),
    path("posts/", PostListCreateAPIView.as_view(), name="posts"),
    path("posts/<int:pk>/", PostDetailAPIView.as_view(), name="post-detail"),
    path("posts/<int:pk>/like/", PostLikeAPIView.as_view(), name="post-like"),
    path("posts/<int:pk>/comments/", PostCommentsAPIView.as_view(), name="post-comments"),
    path("users/<int:pk>/", ProfileAPIView.as_view(), name="profile"),
    path("users/<int:pk>/posts/", ProfilePostsAPIView.as_view(), name="profile-posts"),
    path("users/<int:pk>/follow/", FollowAPIView.as_view(), name="follow"),
    path("users/<int:pk>/<str:kind>/", ProfileConnectionsAPIView.as_view(), name="profile-connections"),
]
