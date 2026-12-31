<script setup>
import authService from '@/services/kratosAuthService';
import { onMounted } from 'vue';

onMounted(() => authService().authorize());
</script>

<template>
  <div />
</template>
