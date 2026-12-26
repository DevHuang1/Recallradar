# Keep kotlinx.serialization generated serializers for the API models.
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**

-keepclassmembers class site.recallradar.app.data.** {
    *** Companion;
}
-keepclasseswithmembers class site.recallradar.app.data.** {
    kotlinx.serialization.KSerializer serializer(...);
}
